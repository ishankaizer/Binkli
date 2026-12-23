/** The drying line: one set of tools for a whole pile of photos. */
import { useEffect, useRef, useState } from 'react';
import type { Board } from '../gl/board';
import { findSubject, maskBounds } from '../state/cut';
import { CUT0, SIZES, type Cut, type Item, type Page } from '../state/doc';
import { askFolder, canFolder, canShare, printAll, printOff, saveEach, saveOne, toFolder } from '../state/export';
import { act, useStore } from '../state/store';
import { Choice, Head, Label, Paint, Slider, Word } from './bits';
import { hangFiles } from './Desk';
import { EdgesTab, EffectsTab } from './Edit';
import { RecipesDrawer } from './Drawers';
import { enqueue, useBoard } from './engine';

const st = useStore.getState;
type Tab = 'effects' | 'recipes' | 'edges' | 'size' | 'save';
let last: Tab = 'recipes';

/** Exactly what will come out for one photo, small. */
function Proof({ b, it, cut }: { b: Board | null; it: Item; cut: Cut }) {
  const ref = useRef<HTMLCanvasElement>(null), key = JSON.stringify([it.src, it.mask, it.stack, it.finish, it.focus, it.flip, it.crop, it.subject, cut]);
  useEffect(() => { if (!b) return; let dead = false; const stop = enqueue(() => void printOff(b, it, cut, 460).then((c) => { const o = ref.current; if (dead || !o) return; o.width = c.width; o.height = c.height; o.getContext('2d')!.drawImage(c, 0, 0); }).catch(() => null)); return () => { dead = true; stop(); }; }, [b, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="proof" data-clear={!cut.mat}><canvas ref={ref} /></div>;
}

export default function LinePanel({ page }: { page: Page }) {
  const board = useBoard(), { sel, solo, job } = useStore(), [tab, setTab] = useState<Tab>(last), items = page.items, cut = page.cut ?? CUT0;
  const it = items.find((i) => i.id === sel) ?? null, ref = it && (solo || !it.own) ? it : items.find((i) => !i.own) ?? items[0], n = items.length, go = (t: Tab) => { setTab(t); last = t; };
  const { drawer } = useStore(); useEffect(() => { if (drawer) { if (drawer === 'export') { setTab('save'); last = 'save'; } st().set({ drawer: null }); } }, [drawer]);
  const add = <label className="filebtn word"><span>add more</span><input type="file" accept="image/*" multiple onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void hangFiles(f); }} /></label>;
  if (!ref) return <section><Head>an empty line</Head><p className="aside">peg up as many photos as you like. whatever you do to one happens to all of them</p>{add}</section>;
  const all = items.filter((i) => !i.own).length;
  return (
    <>
      <section className="crowd"><Head>{`${n} photo${n === 1 ? '' : 's'} on the line`}</Head>
        <div className="words"><Word on={!solo} onClick={() => st().set({ solo: false })}>{all === n ? 'change them all' : `change ${all} of them`}</Word><Word on={solo} disabled={!it} title={it ? undefined : 'tap a photo first'} onClick={() => st().set({ solo: true })}>just this one</Word>{it?.own && <Word onClick={() => { const r = items.find((i) => !i.own); act.patch(it.id, { own: undefined, ...(r ? { stack: r.stack, finish: r.finish } : {}) }); st().set({ solo: false }); }}>match the rest</Word>}</div>
        {!it && <p className="aside">tap a photo to look at it on its own, drag to reorder</p>}
        <div className="words">{add}{it && <Word tone="var(--red)" onClick={() => act.remove(it.id)}>take this one down</Word>}{!it && <Word tone="var(--red)" onClick={act.binPage}>take them all down</Word>}</div></section>
      <nav className="tabs five" aria-label="editing">{(['recipes', 'effects', 'edges', 'size', 'save'] as const).map((t) => <Word key={t} on={t === tab} onClick={() => go(t)}>{t}</Word>)}</nav>
      {tab === 'effects' ? <EffectsTab key={solo ? ref.id : 'all'} item={ref} /> : tab === 'recipes' ? <RecipesDrawer bare /> : tab === 'edges' ? <><CutAll items={solo && it ? [it] : items} busy={!!job} /><EdgesTab item={ref} line /></> : tab === 'size' ? <SizeTab b={board} it={it ?? ref} picked={!!it} cut={cut} /> : <SaveTab b={board} items={items} it={it} proof={it ?? ref} cut={cut} />}
    </>
  );
}

function CutAll({ items, busy }: { items: Item[]; busy: boolean }) {
  const whole = items.filter((i) => !i.mask), done = items.length - whole.length;
  const run = async () => {
    const tag = `g:cut${Date.now()}`; let bad = 0;
    for (const [k, i] of whole.entries()) {
      st().set({ job: { what: 'cutting out', at: k + 1, of: whole.length } });
      try { const mask = await findSubject(i.src!), b = await maskBounds(mask); if (!b) throw new Error('empty'); const { top, ...crop } = b; act.patchAll([i.id], () => ({ mask, crop, peg: top }), tag); } catch { bad++; }
    }
    st().set({ job: null }); st().say(bad ? `${bad} had nothing I could find to cut round` : 'all cut out');
  };
  return <section><Head>cut out</Head><p className="aside">finds the main thing in each photo and loses the background</p><div className="row">{whole.length > 0 && <Label tone="red" disabled={busy} onClick={() => void run()}>{items.length === 1 ? 'cut it out' : `cut out ${done ? `the other ${whole.length}` : `all ${whole.length}`}`}</Label>}{done > 0 && <Word disabled={busy} onClick={() => act.patchAll(items.map((i) => i.id), () => ({ mask: undefined, crop: undefined, peg: undefined }))}>bring backgrounds back</Word>}</div></section>;
}

function SizeTab({ b, it, picked, cut }: { b: Board | null; it: Item; picked: boolean; cut: Cut }) {
  const put = (p: Partial<Cut>, tag?: string) => act.page({ cut: { ...cut, ...p } }, tag), sized = cut.w > 0, f = it.focus ?? [0.5, 0.5], a = it.nat ? it.nat[0] / it.nat[1] : 1, wide = sized && a > cut.w / cut.h;
  return (
    <>
      <section><Head>size</Head><div className="sizes">{SIZES.map((s) => { const w = s.w || (it.nat?.[0] ?? 4), h = s.h || (it.nat?.[1] ?? 3), k = 46 / Math.max(w, h); return <button key={s.id} type="button" className="size" aria-pressed={s.id === cut.size} onClick={() => put({ size: s.id, w: s.w, h: s.h })}><span className="size-box"><i data-same={!s.w} style={{ width: w * k, height: h * k }} /></span><span><b>{s.name}</b><em>{s.note}</em></span></button>; })}</div>
        {cut.size === 'own' && <div className="two"><Slider label="width" min={100} max={4096} step={10} value={cut.w} onChange={(w) => put({ w }, 'cw')} suffix=" px" /><Slider label="height" min={100} max={4096} step={10} value={cut.h} onChange={(h) => put({ h }, 'ch')} suffix=" px" /></div>}</section>
      {sized && <section><Choice label="photos that aren't that shape" options={['crop to fill', 'keep it whole']} value={cut.how === 'fill' ? 0 : 1} onChange={(i) => put({ how: i ? 'whole' : 'fill', ...(i && !cut.mat ? { mat: '#fbfaf5' } : {}) })} />
        {cut.how === 'fill' && !it.mask && (picked ? <Slider label={`this one: keep more of the ${wide ? 'left or right' : 'top or bottom'}`} min={0} max={100} def={50} value={Math.round(f[wide ? 0 : 1] * 100)} onChange={(v) => act.patch(it.id, { focus: wide ? [v / 100, f[1]] : [f[0], v / 100] }, 'focus')} /> : <p className="aside">tap a photo to choose which part of it stays</p>)}</section>}
      <section><Head>behind it</Head><div className="words"><Word on={!cut.mat} onClick={() => put({ mat: '' })}>nothing, see-through</Word><Word on={!!cut.mat} onClick={() => put({ mat: cut.mat || '#fbfaf5' })}>a colour</Word></div>{cut.mat && <Paint label="colour" value={cut.mat} onChange={(mat) => put({ mat }, 'mat')} />}<p className="aside">shows round cut-outs, borders and photos kept whole</p><Proof b={b} it={it} cut={cut} /></section>
    </>
  );
}

function SaveTab({ b, items, it, proof, cut }: { b: Board | null; items: Item[]; it: Item | null; proof: Item; cut: Cut }) {
  const { job } = useStore(), [ready, setReady] = useState<File[] | null>(null), n = items.length, size = SIZES.find((s) => s.id === cut.size) ?? SIZES[0], key = JSON.stringify([items.map((i) => [i.id, i.stack, i.finish, i.mask, i.focus]), cut]);
  useEffect(() => setReady(null), [key]);
  const make = async (l: Item[], out: (f: File) => unknown) => { if (!b) return 0; const { done, failed } = await printAll(b, l, cut, (k) => st().set({ job: { what: 'developing', at: k + 1, of: l.length } }), out); st().set({ job: null }); if (failed.length) st().say(`${failed.length} didn't come out: ${failed.slice(0, 2).join(', ')}`); return failed.length ? 0 : done; };
  const go = async (l: Item[]) => {
    if (canShare()) { const files: File[] = []; await make(l, (f) => files.push(f)); if (files.length) setReady(files); return; }
    const k = await make(l, saveOne); if (k) st().say(k === 1 ? 'saved to your downloads' : `${k} pictures saved to your downloads`);
  };
  const folder = async () => { let d: Awaited<ReturnType<typeof askFolder>>; try { d = await askFolder(); } catch { return; } const k = await make(items, (f) => toFolder(d, f)); if (k) st().say(`${k} pictures saved in "${d.name}"`); };
  return (
    <section><Head>save</Head><Proof b={b} it={proof} cut={cut} />
      <p className="aside">{size.id === 'same' ? 'each at its own size' : `${size.name}, ${cut.w} × ${cut.h}`}</p>
      <Choice label="file" options={['small, for sharing', 'full quality']} value={cut.type === 'full' ? 1 : 0} onChange={(i) => act.page({ cut: { ...cut, type: i ? 'full' : 'small' } })} />
      <p className="aside">{cut.type === 'full' ? 'PNG, nothing lost. big files' : `JPG${size.id === 'same' ? ', up to 2048 px' : ''}. see-through ones stay PNG`}</p>
      {ready ? <><div className="row"><Label tone="red" onClick={() => void navigator.share({ files: ready }).then(() => setReady(null)).catch(() => null)}>{`send ${ready.length} to photos`}</Label></div><Word onClick={() => void saveEach(ready)}>download them instead</Word></>
        : <><div className="row"><Label tone="red" disabled={!!job || !b} onClick={() => void go(items)}>{job ? `${job.what} ${job.at} of ${job.of}` : n === 1 ? 'save it' : `save all ${n}`}</Label>{it && n > 1 && <Label disabled={!!job || !b} onClick={() => void go([it])}>just this one</Label>}</div>{canFolder() && n > 1 && <Word disabled={!!job || !b} onClick={() => void folder()}>save into a folder</Word>}<p className="aside">{n > 1 ? `${n} separate files, no zip. your browser may ask once if that's all right` : ''}</p></>}
    </section>
  );
}
