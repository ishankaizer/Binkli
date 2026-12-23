import { useEffect, useMemo, useState } from 'react';
import { FAT, MAT, MATERIALS } from '../gl/materials';
import { PAPER_PRESETS, TAPE_PRESETS } from '../gl/stock';
import { defaultText } from '../gl/type';
import { loadPic, putAsset } from '../state/assets';
import { DESKS, FIN, PAPERS, paper, photo, sticker, tape, words, type DeskKind, type Item, type Page } from '../state/doc';
import { FORMATS, extOf, itemBlob, pageBlob, pageTex, save } from '../state/export';
import { MOODS, RECIPES, cook, type Mood, type Recipe } from '../state/recipes';
import { PICTURES, SCENES, fill } from '../state/starter';
import { act, followers, here, useStore } from '../state/store';
import { Choice, Few, Head, Label, Paint, Slider, Word } from './bits';
import { addFiles, hangFiles } from './Desk';
import { MatGrid } from './Edit';
import { useBoard, useRender } from './engine';
import { ItemThumb, Peel, StackThumb, Swatch } from './Thumbs';

const st = useStore.getState;
const SHEET: [string, number][] = [['cat-pink', 0.875], ['trex', 0.99], ['tomato', 1.016], ['star-face', 0.889], ['shark-toilet', 0.655], ['monkey-red', 0.966], ['monkey-yellow', 0.983], ['frog', 1.68], ['dragon-blue', 1.16], ['caterpillar-clown', 1.056], ['fish-ok', 1.065], ['fish-starburst', 1.506], ['fishman-run', 1.362], ['tiger-fat', 1.183], ['tiger-leap', 1.194], ['nugget', 0.967], ['monster-eye', 0.898], ['sponge-doodle', 1.275], ['worm-1', 2.13], ['worm-2', 3.28], ['worm-4', 1.55]];

export function Stickers() {
  const [coat, setCoat] = useState<'gloss' | 'holo' | 'puffy' | 'glitter'>('gloss');
  const sheet = (l: [string, number][], from: number) => <div className="grid sheet">{l.map(([n, a], i) => { const mk = () => ({ ...sticker(`/art/stickers/${n}.webp`, a, 0, 0, from ? 300 : 210), finish: { ...FIN.sticker, coat } }); return <Peel key={n} name={`${n.replace(/-/g, ' ')} sticker`} make={mk}><ItemThumb it={{ ...mk(), seed: i + from, rot: 0 }} px={210} /></Peel>; })}</div>;
  return <section><Head>stickers</Head><p className="aside">tap one, or peel it off and drag it over</p>
    <div className="words">{(['gloss', 'holo', 'puffy', 'glitter'] as const).map((c) => <Word key={c} on={c === coat} onClick={() => setCoat(c)}>{c}</Word>)}</div>
    {sheet(SHEET, 0)}
    <label className="filebtn word"><span>make one from your own picture</span><input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const src = await putAsset(f), p = await loadPic(src); act.add({ ...sticker(src, p.w / p.h, 800, 560, 340) }); st().set({ drawer: null, tool: 'pick' }); st().say('now tap the thing you want to keep'); } catch { st().say("couldn't open that one"); } }} /></label>
    <Head>famous faces</Head>{sheet(FAMOUS, 40)}</section>;
}
const FAMOUS: [string, number][] = [['ducreux', 0.756], ['mona-lisa', 0.742], ['pearl-earring', 0.622], ['vangogh', 0.804], ['hare', 0.773], ['ermine', 0.688], ['rhino', 1.429], ['astronaut', 0.866]];
const SAY: [string, string, string][] = [['weird', 'puffy', 'bagel'], ['oh no', 'balloon', 'climate'], ['LOVE', 'chrome', 'chango'], ['hiya!', 'cut', 'dyna'], ['nope', 'fur', 'bagel'], ['yum', 'jelly', 'bagel'], ['best day', 'stitched', 'pacifico'], ['open late', 'neon', 'shantell'], ['WOW', 'block', 'anton'], ['dear diary', 'crayon', 'brush'], ['exhibit a', 'label', 'anton'], ['squish', 'clay', 'dyna']];
export function WordsDrawer() {
  return <section><Head>words</Head><p className="aside">pick one, then write whatever you like</p><div className="grid says">{SAY.map(([v, m, f]) => { const mk = () => words({ ...defaultText(v), mat: m, font: f, c1: MAT.get(m)!.inks[0], c2: MAT.get(m)!.inks[1] }, 0, 0, v.length > 6 ? 120 : 170); return <Peel key={v} name={`${v} in ${MAT.get(m)!.name}`} make={mk}><ItemThumb it={{ ...mk(), rot: 0, seed: 3 }} k={`say|${v}|${m}|${f}`} px={260} /></Peel>; })}</div></section>;
}
export const TapeDrawer = () => <section><Head>tape</Head><p className="aside">pull off a strip</p><div className="grid tapes">{TAPE_PRESETS.map((p) => <Peel key={p.name} name={`${p.name} tape`} make={() => tape(p.stock, 0, 0)}><ItemThumb it={{ ...tape(p.stock, 0, 0), seed: 2, rot: 0 }} px={300} /></Peel>)}</div></section>;
export const PapersDrawer = () => <section><Head>paper scraps</Head><p className="aside">torn on the way out of the drawer</p><div className="grid papers">{PAPER_PRESETS.map((p) => <Peel key={p.name} name={`${p.name} paper`} make={() => paper(p.stock, 0, 0)}><ItemThumb it={{ ...paper(p.stock, 0, 0), seed: 5, rot: 0 }} px={220} /></Peel>)}</div></section>;

export function CrayonDrawer() {
  const { crayon, tool } = useStore(), m = MAT.get(crayon.mat) ?? MATERIALS[0], put = (p: Partial<typeof crayon>) => st().set({ crayon: { ...crayon, ...p } });
  return <section><Head>draw</Head><p className="aside">scribble on the page. it doesn't have to be crayon</p><Label tone={tool === 'crayon' ? 'red' : 'blue'} onClick={() => st().set({ tool: tool === 'crayon' ? 'move' : 'crayon' })}>{tool === 'crayon' ? 'stop drawing' : 'keep drawing'}</Label>
    <Slider label="steady hand" min={0} max={100} def={45} value={crayon.smooth} onChange={(smooth) => put({ smooth })} /><Slider label="pointed ends" min={0} max={100} def={0} value={crayon.taper} onChange={(taper) => put({ taper })} />
    <Slider label="how fat" min={4} max={90} def={16} value={crayon.size} onChange={(size) => put({ size })} /><Paint label={m.labels?.[0] ?? 'colour'} value={crayon.c1} onChange={(c1) => put({ c1 })} />{m.labels?.[1] && <Paint label={m.labels[1]} value={crayon.c2} onChange={(c2) => put({ c2 })} />}
    <MatGrid value={crayon.mat} onPick={(mat) => put({ mat, c1: MAT.get(mat)!.inks[0], c2: MAT.get(mat)!.inks[1], size: FAT.has(mat) ? Math.max(38, crayon.size) : crayon.size })} /></section>;
}

let lastMood: Mood | 'mine' = 'soft';
export function RecipesDrawer({ bare }: { bare?: boolean }) {
  const { doc, sel, more, solo, mine } = useStore(), page = here(doc), items = page.items, [mood, setMood] = useState(lastMood === 'mine' && !mine.length ? 'soft' : lastMood);
  const own = items.find((i) => i.id === sel), it = (own && (page.kind !== 'line' || solo || !own.own) ? own : null) ?? (page.kind === 'line' ? items.find((i) => !i.own) ?? items[0] : [...items].reverse().find((i) => i.kind === 'photo')) ?? null, n = it ? new Set(followers(it.id)).size : 0;
  useEffect(() => () => st().set({ preview: null }), []); void more;
  const list = mood === 'mine' ? mine : RECIPES.filter((r) => r.mood === mood), pick = (m: Mood | 'mine') => { setMood(m); lastMood = m; };
  return <section>{!bare && <Head>recipes</Head>}<p className="aside">{it ? `${matchMedia('(hover: hover)').matches ? 'hover to try one on, tap to keep it' : 'tap one to put it'}${n > 1 ? ` on all ${n}` : ''}` : 'put a photo on the page first, then come back'}</p>
    <div className="words">{MOODS.filter((m) => m.id !== 'mine' || mine.length).map((m) => <Word key={m.id} on={m.id === mood} onClick={() => pick(m.id)}>{m.name}</Word>)}</div>
    <div className="folders">{list.map((r) => <Card key={r.id} r={r} it={it} />)}</div>
    {mood !== 'mine' && !mine.length && <p className="aside">your own go here too: stack up some effects, then press "save as a recipe"</p>}</section>;
}
function Card({ r, it }: { r: Recipe; it: Item | null }) {
  const stack = useMemo(() => cook(r), [r]);
  return <div className="recipe"><button type="button" className="folder" data-plain={!r.folder} data-recipe={r.id} disabled={!it} onPointerEnter={(e) => it && e.pointerType === 'mouse' && st().set({ preview: { ids: followers(it.id), stack } })} onPointerLeave={() => st().set({ preview: null })} onClick={() => { if (!it) return; st().set({ preview: null }); act.look(it.id, () => ({ stack: cook(r) })); st().say(`${r.name}. nice.`); }}>
    <span className="folder-art">{it && <span className="folder-slip"><StackThumb k={r.id} it={it} stack={stack} /></span>}{r.folder && <img src={`/folders/${r.folder}.png`} alt="" draggable={false} loading="lazy" />}</span><b>{r.name}</b><i>{r.note}</i></button>
    {r.mood === 'mine' && <Word tone="var(--red)" onClick={() => act.binRecipe(r.id)}>bin</Word>}</div>;
}

export function PhotosDrawer() {
  return <><section><Head>photos</Head><p className="aside">nothing you add ever leaves this computer</p>
    <div className="row"><label className="filebtn"><Label tone="red" as="span">choose photos</Label><input type="file" accept="image/*" multiple aria-label="choose photos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} /></label>
      <label className="filebtn"><Label tone="blue" as="span">batch edit</Label><input type="file" accept="image/*" multiple aria-label="batch edit photos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void hangFiles(f); }} /></label></div>
    <p className="aside">batch edit hangs a whole pile on a line, so one look goes on all of them</p></section>
    <section><Head>borrow a famous one</Head><div className="grid pics">{PICTURES.map((p, i) => <Peel key={p.id} name={p.name} make={() => photo(`/art/pictures/${p.id}.webp`, p.w, p.h, 0, 0, 480)}><ItemThumb it={{ ...photo(`/art/pictures/${p.id}.webp`, p.w, p.h, 0, 0, 480), rot: 0, seed: i }} px={200} /></Peel>)}</div></section>
    <section><Head>set the page for me</Head><div className="words">{SCENES.map((s) => <Word key={s.id} onClick={() => fill(s)}>{s.name}</Word>)}</div></section></>;
}

const mac = /mac|iphone|ipad/i.test(navigator.platform), K = mac ? '⌘' : 'Ctrl', A = mac ? '⌥' : 'Alt';
const KEYS: [string, [string, string][]][] = [
  ['pick things up', [['click', 'pick one'], ['shift click', 'add another'], ['drag on nothing', 'draw a box round several'], [`${K} A`, 'pick everything'], ['Esc', 'let go']]],
  ['copy and undo', [[`${K} C / X / V`, 'copy, cut, paste'], [`${A} drag`, 'pull off a duplicate'], [`${K} D`, 'duplicate'], [`${K} ${A} C / V`, 'copy the look, paste the look'], [`${K} Z`, 'undo'], [`${K} shift Z`, 'redo'], ['delete', 'bin it']]],
  ['move and shape', [['arrows', 'nudge, shift for more'], ['shift drag', 'keep it straight'], ['shift turn', 'snap every 15°'], [`${A} corner`, 'resize from the middle'], ['shift H', 'flip'], ['] and [', 'up or down a layer, shift for all the way']]],
  ['tools', [['V', 'move'], ['B or P', 'draw, then [ and ] for fatness'], ['K', 'scissors'], ['T', 'words'], ['S', 'stickers'], ['I', 'photos'], ['R', 'recipes'], ['L', 'torch'], [`${K} S`, 'save']]],
  ['look around', [[`${K} + and −`, 'closer, further'], [`${K} 0`, 'whole page'], ['space drag', 'slide about'], ['?', 'this list']]],
];
export const KeysDrawer = () => <>{KEYS.map(([h, l]) => <section key={h}><Head>{h}</Head><dl className="keys">{l.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>)}</>;

let lastFull = false;
export function ExportDrawer() {
  const board = useBoard(), { doc, sel, dark } = useStore(), page = here(doc), item = page.items.find((i) => i.id === sel) ?? null; const [fmt, setFmt] = useState(FORMATS[0]); const [torch, setTorch] = useState(dark); const [busy, setBusy] = useState(false); const [full, setFull] = useState(lastFull); const size = (v: boolean) => { setFull(v); lastFull = v; };
  const run = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); await new Promise((r) => setTimeout(r, 40)); try { await f(); } catch (e) { console.warn(e); st().say("that didn't work. try a smaller size"); } finally { setBusy(false); } };
  const key = `x|${fmt.id}|${torch}|${doc.desk}|${doc.deskSrc ?? ''}|${JSON.stringify(page)}`; const ref = useRender(key, async (b) => { await b.load(page.items); return pageTex(b, page, fmt, torch, 560 / Math.max(fmt.w, fmt.h)); });
  return <section><Head>take it home</Head><div className="proof" data-f={fmt.id}><canvas ref={ref} /></div>
    <div className="words">{FORMATS.map((f) => <Word key={f.id} on={f.id === fmt.id} title={f.note} onClick={() => setFmt(f)}>{f.name}</Word>)}</div><div className="words"><Word on={torch} onClick={() => setTorch(!torch)}>by torchlight</Word><span className="aside">{fmt.note}</span></div>
    <Choice label="file" options={['small, for sharing', 'full quality']} value={full ? 1 : 0} onChange={(i) => size(i === 1)} />
    <div className="row"><Label tone="red" disabled={busy || !board} onClick={() => void run(async () => { const f = await pageBlob(board!, page, fmt, torch, full); save(f, `binkli-${fmt.id}.${extOf(f)}`); st().say('saved to your downloads'); })}>{busy ? 'developing' : 'save picture'}</Label><Label tone="blue" disabled={busy || !board} onClick={() => void run(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pageBlob(board!, page, fmt, torch, true) })]); st().say('copied'); })}>copy</Label></div>
    {item && <><Head>just this one</Head><p className="aside">the thing you picked, on its own, see-through behind</p><Label disabled={busy || !board} onClick={() => void run(async () => { const f = await itemBlob(board!, item, full); save(f, `binkli-cutout.${extOf(f)}`); st().say('saved to your downloads'); })}>save cut-out</Label></>}</section>;
}

function PageThumb({ page }: { page: Page }) {
  const { desk, deskSrc } = useStore((s) => s.doc); void desk; void deskSrc;
  const ref = useRender(`pg|${JSON.stringify(page)}`, async (b) => { await b.load(page.items); return b.renderPage(page, 176, 123, { x: 800, y: 560, z: 0.11 }, { bare: true }); }); return <canvas ref={ref} />;
}
export function PageDrawer() {
  const { doc } = useStore(), page = here(doc);
  const ownDesk = async (f?: File) => { if (!f) return; try { const src = await putAsset(f); await loadPic(src); st().edit((d) => ({ ...d, desk: 'custom', deskSrc: src })); } catch { st().say("couldn't open that one"); } };
  return (
    <>
      <section><Head>notebook paper</Head><div className="grid sw"><Few n={9} of="papers">{PAPERS.map((p) => <button key={p.id} type="button" className="thing" aria-pressed={p.id === page.paper} onClick={() => act.page({ paper: p.id })}><span className="chipart"><Swatch kind="paper" paper={p.id} desk="felt" /></span><b>{p.name}</b></button>)}</Few></div><Slider label="scrunched" min={0} max={100} def={45} value={page.crumple} onChange={(crumple) => act.page({ crumple }, 'crumple')} /></section>
      <section><Head>behind the notebook</Head><div className="grid sw"><label className="thing filebtn" data-on={doc.desk === 'custom'}><span className="chipart">{doc.deskSrc ? <Swatch kind="desk" paper="plain" desk="custom" src={doc.deskSrc} /> : <em>+</em>}</span><b>your own</b><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void ownDesk(f); }} /></label><Few n={8} of="backgrounds">{DESKS.filter((d) => d.id !== 'custom').map((d) => <button key={d.id} type="button" className="thing" aria-pressed={d.id === doc.desk} onClick={() => st().edit((x) => ({ ...x, desk: d.id as DeskKind }))}><span className="chipart"><Swatch kind="desk" paper="plain" desk={d.id} /></span><b>{d.name}</b></button>)}</Few></div></section>
      <section><Head>pages</Head><div className="pages">{doc.pages.map((p, i) => <button key={p.id} type="button" className="pagelet" aria-pressed={i === doc.at} aria-label={`page ${i + 1}`} onClick={() => act.go(i)}><PageThumb page={p} /></button>)}</div>
        <div className="row"><Label tone="blue" onClick={act.fresh}>fresh page</Label><Label tone="black" onClick={act.binPage}>bin this page</Label></div><Word onClick={() => st().set({ drawer: 'keys' })}>keyboard shortcuts</Word></section>
    </>
  );
}
