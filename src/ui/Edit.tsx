/** Everything you can do to the thing you have picked up. */
import { Reorder } from 'framer-motion';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BLENDS, EFFECTS, FX, GROUPS, defaults, newLayer, type GroupId, type Layer, type Params } from '../fx';
import { COATS, CUTS, type Finish } from '../gl/finish';
import { MAT, MATERIALS } from '../gl/materials';
import { PAPER_PRESETS, PATTERNS, TAPE_PRESETS } from '../gl/stock';
import { FONTS } from '../gl/type';
import { loadPic, putAsset } from '../state/assets';
import { warmCutter } from '../state/cut';
import type { Item } from '../state/doc';
import { act, useStore } from '../state/store';
import { Choice, Head, Label, Paint, Slider, Word } from './bits';
import { lettering } from './engine';
import { FxThumb, ItemThumb, StepThumb, layerName } from './Thumbs';

const set = useStore.getState;
type Tab = 'words' | 'stuff' | 'effects' | 'edges' | 'arrange';
let lastTab: Tab = 'effects', lastGroup: GroupId = 'print';

export default function Edit({ item }: { item: Item }) {
  const first: Tab | null = item.kind === 'text' ? 'words' : item.kind === 'photo' || item.kind === 'sticker' ? null : 'stuff';
  const tabs: Tab[] = [...(first ? [first] : []), 'effects', ...(item.kind === 'tape' ? [] : ['edges' as const]), 'arrange'];
  const [tab, setTab] = useState<Tab>(first ?? (tabs.includes(lastTab) ? lastTab : 'effects'));
  const go = (t: Tab) => { setTab(t); lastTab = t; };
  return (
    <>
      <nav className="tabs" aria-label="editing">{tabs.map((t) => <Word key={t} on={t === tab} onClick={() => go(t)}>{t === 'stuff' ? (item.kind === 'drawing' ? 'crayon' : item.kind) : t}</Word>)}</nav>
      {tab === 'words' && <WordsTab item={item} />}
      {tab === 'stuff' && <StuffTab item={item} />}
      {tab === 'effects' && <EffectsTab item={item} />}
      {tab === 'edges' && <EdgesTab item={item} />}
      {tab === 'arrange' && <ArrangeTab item={item} />}
    </>
  );
}

const setStack = (id: string, f: (s: Layer[]) => Layer[], tag?: string) => act.patch(id, (i) => ({ stack: f(i.stack) }), tag);
const rnd = (a: number, b: number, s = 1) => Math.round((a + Math.random() * (b - a)) / s) * s;
/** Shake one effect's settings, staying in the tasteful middle of each range. */
function shake(l: Layer): Params {
  const e = FX.get(l.fx)!, p: Params = { ...l.params };
  for (const [k, d] of Object.entries(e.params)) if (d.t === 'num') { const r = (d.max - d.min) * 0.32; p[k] = Math.min(d.max, Math.max(d.min, rnd(d.def - r, d.def + r, d.step ?? 1))); } else if (d.t === 'pick') p[k] = rnd(0, d.options.length - 1); else if (d.t === 'ink') p[k] = ['#1b1a22', '#ff4a30', '#2f49d1', '#1f8f5f', '#ff7db8', '#ffc21f', '#7c5cd6', '#f4efe2'][rnd(0, 7)];
  return p;
}

function EffectsTab({ item }: { item: Item }) {
  const [open, setOpen] = useState<string | null>(item.stack.at(-1)?.id ?? null);
  const [group, setGroup] = useState<GroupId>(lastGroup); const [q, setQ] = useState(''); const dq = useDeferredValue(q.trim().toLowerCase());
  const layer = item.stack.find((l) => l.id === open) ?? null, e = layer ? FX.get(layer.fx) : null;
  const list = useMemo(() => (dq ? EFFECTS.filter((x) => `${x.name} ${x.group} ${x.tags ?? ''} ${x.id}`.toLowerCase().includes(dq)) : EFFECTS.filter((x) => x.group === group)), [dq, group]);
  const patch = (p: Partial<Layer>, tag?: string) => layer && setStack(item.id, (s) => s.map((l) => (l.id === layer.id ? { ...l, ...p } : l)), tag);
  const hover = (id: string | null) => set().set({ preview: id ? { id: item.id, stack: [...item.stack, newLayer(id)] } : null });
  useEffect(() => () => set().set({ preview: null }), []);
  const add = (id: string) => { const l = newLayer(id); set().set({ preview: null }); setStack(item.id, (s) => [...s, l]); setOpen(l.id); document.querySelector('.panel-in')?.scrollTo({ top: 0, behavior: 'smooth' }); };
  const surprise = () => { const n = rnd(1, 3), pool = [...EFFECTS].sort(() => Math.random() - 0.5), used = new Set<string>(), s: Layer[] = []; for (const x of pool) { if (used.has(x.group) || s.length >= n || ['levels', 'sharpen', 'blur'].includes(x.id)) continue; used.add(x.group); const l = newLayer(x.id); s.push({ ...l, params: shake(l) }); } setStack(item.id, () => s); setOpen(s.at(-1)?.id ?? null); };
  return (
    <>
      {item.stack.length > 0 && (
        <section className="stack">
          <Reorder.Group axis="x" values={item.stack} onReorder={(s) => setStack(item.id, () => s, `order`)} className="film" layoutScroll>
            {item.stack.map((l, i) => (
              <Reorder.Item key={l.id} value={l} className="frame" data-on={l.id === open} data-off={!l.on} onClick={() => setOpen(l.id)} whileDrag={{ scale: 1.08, zIndex: 3 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }} tabIndex={0} role="button" aria-label={`${layerName(l)}, step ${i + 1}`} onKeyDown={(k) => k.key === 'Enter' && setOpen(l.id)}>
                <StepThumb it={item} n={i + 1} />
              </Reorder.Item>
            ))}
          </Reorder.Group>
          {layer && e && (
            <div className="layer" key={layer.id}>
              <header><h3>{e.name}</h3><div><Word onClick={() => patch({ on: !layer.on })} title="on / off">{layer.on ? 'hide' : 'show'}</Word><Word onClick={() => patch({ params: shake(layer) })} title="random settings">shake</Word><Word onClick={() => patch({ params: defaults(e), mix: 100, blend: 0 })}>reset</Word><Word tone="var(--red)" onClick={() => { setStack(item.id, (s) => s.filter((l) => l.id !== layer.id)); setOpen(item.stack.filter((l) => l.id !== layer.id).at(-1)?.id ?? null); }}>bin</Word></div></header>
              {Object.entries(e.params).map(([k, d]) => { const v = layer.params[k] ?? d.def, ch = (x: number | string) => patch({ params: { ...layer.params, [k]: x } }, `p:${layer.id}:${k}`);
                return d.t === 'num' ? <Slider key={k} label={d.label} min={d.min} max={d.max} step={d.step} def={d.def} value={Number(v)} onChange={ch} /> : d.t === 'ink' ? <Paint key={k} label={d.label} value={String(v)} onChange={ch} /> : d.t === 'pick' ? <Choice key={k} label={d.label} options={d.options} value={Number(v)} onChange={ch} /> : <label key={k} className="field"><span>{d.label}</span><input value={String(v)} maxLength={80} onChange={(x) => ch(x.target.value)} /></label>; })}
              <Slider label="how much" min={0} max={100} def={100} value={layer.mix} onChange={(mix) => patch({ mix }, `mix:${layer.id}`)} suffix="%" />
              <label className="field pick"><span>mixed in as</span><select value={layer.blend} onChange={(x) => patch({ blend: Number(x.target.value) })}>{BLENDS.map((b, i) => <option key={b} value={i}>{b}</option>)}</select></label>
            </div>
          )}
        </section>
      )}
      <section>
        <div className="find"><input type="search" value={q} onChange={(x) => setQ(x.target.value)} placeholder={`find one of ${EFFECTS.length} effects`} aria-label="find an effect" /><Word onClick={surprise}>surprise me</Word></div>
        {!dq && <nav className="groups" aria-label="kinds of effect">{GROUPS.map((g) => <Word key={g.id} on={g.id === group} onClick={() => { setGroup(g.id); lastGroup = g.id; }}>{g.name}</Word>)}</nav>}
        <div className="grid fxs">{list.map((x) => <FxThumb key={x.id} e={x} it={item} onPick={() => add(x.id)} onHover={(on) => hover(on ? x.id : null)} />)}</div>
        {dq && !list.length && <p className="aside">nothing called that. yet.</p>}
      </section>
    </>
  );
}

function EdgesTab({ item }: { item: Item }) {
  const f = item.finish, put = (p: Partial<Finish>, tag?: string) => act.patch(item.id, (i) => ({ finish: { ...i.finish, ...p } }), tag);
  const plain = { ...item, stack: [], rot: 0 };
  const cuttable = !!item.src, tool = useStore((s) => s.tool);
  return (
    <>
      {cuttable && (
        <section><Head>cut it out</Head>
          <div className="row"><Label tone="red" onClick={() => { warmCutter(); set().set({ tool: tool === 'pick' ? 'move' : 'pick' }); if (tool !== 'pick') set().say('tap the thing you want to keep'); }}>{tool === 'pick' ? 'never mind' : 'tap to cut'}</Label><Label tone="blue" onClick={() => { set().set({ tool: tool === 'scissors' ? 'move' : 'scissors' }); if (tool !== 'scissors') set().say('draw around the bit you want'); }}>{tool === 'scissors' ? 'put down' : 'scissors'}</Label></div>
          {(item.mask || (item.crop && (item.crop.w < 0.999 || item.crop.h < 0.999))) && <Word onClick={() => { const c = item.crop ?? { x: 0, y: 0, w: 1, h: 1 }; act.patch(item.id, { mask: undefined, crop: undefined, w: item.w / c.w, h: item.h / c.h }); }}>bring the whole picture back</Word>}
        </section>
      )}
      <section><Head>edge</Head><div className="grid edges">{CUTS.map((c) => <button key={c.id} type="button" className="thing" aria-pressed={c.id === f.cut} onClick={() => put({ cut: c.id })}><ItemThumb it={{ ...plain, finish: { ...f, cut: c.id, coat: 'gloss' } }} px={150} /><b>{c.name}</b></button>)}</div>
        {f.cut !== 'bare' && <><Slider label="border" min={0} max={16} step={0.5} def={5} value={f.border} onChange={(border) => put({ border }, 'border')} /><Paint label="border colour" value={f.colour} onChange={(colour) => put({ colour }, 'bcol')} /></>}
        {(f.cut === 'print' || f.cut === 'instant' || f.cut === 'bare') && !item.mask && item.kind !== 'text' && item.kind !== 'drawing' && <Slider label="round corners" min={0} max={50} def={0} value={f.round} onChange={(round) => put({ round }, 'round')} />}
      </section>
      <section><Head>surface</Head><div className="grid edges">{COATS.map((c) => <button key={c.id} type="button" className="thing" aria-pressed={c.id === f.coat} onClick={() => put({ coat: c.id })}><ItemThumb it={{ ...plain, finish: { ...f, coat: c.id } }} px={150} /><b>{c.name}</b></button>)}</div></section>
    </>
  );
}

function WordsTab({ item }: { item: Item }) {
  const t = item.text!, put = (p: Partial<typeof t>, tag?: string) => act.patch(item.id, (i) => ({ text: { ...i.text!, ...p } }), tag); const m = MAT.get(t.mat) ?? MATERIALS[0]; const ref = useRef<HTMLTextAreaElement>(null);
  const bit = [...t.value.replace(/\s/g, '')].slice(0, 2).join('') || 'Aa';
  return (
    <>
      <section><textarea id="words-input" ref={ref} className="write" rows={2} value={t.value} maxLength={240} spellCheck={false} aria-label="your words" onChange={(e) => put({ value: e.target.value }, 'value')} /></section>
      <section><Head>made of</Head><div className="grid mats">{MATERIALS.map((x) => { const l = lettering(bit, x.id, t.font); return <button key={x.id} type="button" className="thing" aria-pressed={x.id === t.mat} onClick={() => put({ mat: x.id, c1: x.inks[0], c2: x.inks[1] })}><ItemThumb it={l} px={170} /><b>{x.name}</b></button>; })}</div>
        <Paint label={m.labels?.[0] ?? 'colour'} value={t.c1} onChange={(c1) => put({ c1 }, 'c1')} />{m.labels?.[1] && <Paint label={m.labels[1]} value={t.c2} onChange={(c2) => put({ c2 }, 'c2')} />}</section>
      <section><Head>lettering</Head><div className="faces">{FONTS.map((f) => <button key={f.id} type="button" className="face" aria-pressed={f.id === t.font} style={{ fontFamily: f.css, fontWeight: f.weight ?? 400, fontSize: `${(f.k ?? 1) * 1.35}rem` }} onClick={() => put({ font: f.id })}>{f.name}</button>)}</div>
        <Slider label="arch" min={-100} max={100} def={0} value={t.bend} onChange={(bend) => put({ bend }, 'bend')} /><Slider label="jumble" min={0} max={100} def={0} value={t.jumble} onChange={(jumble) => put({ jumble }, 'jumble')} /><Slider label="letter gaps" min={-20} max={60} def={0} value={t.spacing} onChange={(spacing) => put({ spacing }, 'spacing')} />
        {t.value.includes('\n') && <><Slider label="line gaps" min={60} max={180} def={100} value={t.leading} onChange={(leading) => put({ leading }, 'leading')} /><Choice label="line up" options={['left', 'center', 'right']} value={['left', 'center', 'right'].indexOf(t.align)} onChange={(i) => put({ align: (['left', 'center', 'right'] as const)[i] })} /></>}</section>
    </>
  );
}

function StuffTab({ item }: { item: Item }) {
  if (item.drawing) { const g = item.drawing, put = (p: Partial<typeof g>, tag?: string) => act.patch(item.id, (i) => ({ drawing: { ...i.drawing!, ...p } }), tag), m = MAT.get(g.mat) ?? MATERIALS[0];
    return <section><Head>drawn with</Head><MatGrid value={g.mat} onPick={(x) => put({ mat: x, c1: MAT.get(x)!.inks[0], c2: MAT.get(x)!.inks[1] })} /><Paint label={m.labels?.[0] ?? 'colour'} value={g.c1} onChange={(c1) => put({ c1 }, 'c1')} />{m.labels?.[1] && <Paint label={m.labels[1]} value={g.c2} onChange={(c2) => put({ c2 }, 'c2')} />}</section>; }
  const s = item.stock; if (!s) return null; const put = (p: Partial<typeof s>, tag?: string) => act.patch(item.id, (i) => ({ stock: { ...i.stock!, ...p } }), tag);
  return (
    <section><Head>{item.kind === 'tape' ? 'roll' : 'sheet'}</Head><div className={`grid ${item.kind === 'tape' ? 'rolls' : 'edges'}`}>{(item.kind === 'tape' ? TAPE_PRESETS : PAPER_PRESETS).map((p) => <button key={p.name} type="button" className="thing" aria-pressed={JSON.stringify(p.stock) === JSON.stringify(s)} onClick={() => put(p.stock)}><ItemThumb it={{ ...item, w: item.kind === 'tape' ? 200 : 200, h: item.kind === 'tape' ? 46 : 150, seed: 4, rot: 0, stack: [], stock: p.stock }} px={170} /><b>{p.name}</b></button>)}</div>
      <label className="field pick"><span>pattern</span><select value={s.pattern} onChange={(e) => put({ pattern: Number(e.target.value) })}>{PATTERNS.map((p, i) => <option key={p} value={i}>{p}</option>)}</select></label>
      {(['first colour', 'second colour', 'third colour'] as const).map((l, i) => <Paint key={l} label={l} value={s.c[i]} onChange={(c) => put({ c: s.c.map((x, j) => (j === i ? c : x)) as typeof s.c }, `c${i}`)} />)}
      <Word onClick={() => put({ seed: rnd(1, 90) })}>shuffle the pattern</Word></section>
  );
}
export function MatGrid({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return <div className="grid mats">{MATERIALS.map((x) => { const it: Item = { ...lettering('a', x.id, 'bagel'), kind: 'drawing', text: undefined, w: 200, h: 110, drawing: { mat: x.id, c1: x.inks[0], c2: x.inks[1], strokes: [{ w: 0.14, pts: [0.14, 0.66, 0.2, 0.42, 0.29, 0.27, 0.38, 0.4, 0.42, 0.62, 0.5, 0.75, 0.6, 0.58, 0.66, 0.38, 0.75, 0.27, 0.83, 0.42, 0.87, 0.62] }] } }; return <button key={x.id} type="button" className="thing" aria-pressed={x.id === value} onClick={() => onPick(x.id)}><ItemThumb it={it} px={150} /><b>{x.name}</b></button>; })}</div>;
}

function ArrangeTab({ item }: { item: Item }) {
  const swap = async (f: File | undefined) => { if (!f) return; try { const src = await putAsset(f), p = await loadPic(src), long = Math.max(item.w, item.h), k = long / Math.max(p.w, p.h); act.patch(item.id, { src, mask: undefined, crop: undefined, w: p.w * k, h: p.h * k }); } catch { set().say("couldn't open that one"); } };
  return (
    <>
      <section><Head>order</Head><div className="words"><Word onClick={() => act.restack(item.id, 'front')}>to the top</Word><Word onClick={() => act.restack(item.id, 'up')}>up one</Word><Word onClick={() => act.restack(item.id, 'down')}>down one</Word><Word onClick={() => act.restack(item.id, 'back')}>to the bottom</Word></div></section>
      <section><Head>position</Head><Slider label="turn" min={-180} max={180} def={0} value={item.rot} onChange={(rot) => act.patch(item.id, { rot }, 'rot')} suffix="°" /><div className="words"><Word on={item.flip} onClick={() => act.patch(item.id, { flip: !item.flip })}>flip it</Word><Word onClick={() => act.patch(item.id, { rot: 0 })}>straighten</Word><Word onClick={() => act.patch(item.id, { seed: rnd(1, 999) })} title="new tears, new wear, same thing">re-roll texture</Word></div></section>
      <section><div className="row"><Label onClick={() => act.duplicate(item.id)}>duplicate</Label><Label tone="red" onClick={() => act.remove(item.id)}>bin it</Label></div>
        {item.kind === 'photo' && <label className="filebtn word"><span>swap the photo</span><input type="file" accept="image/*" onChange={(e) => void swap(e.target.files?.[0])} /></label>}
        <Word on={!!item.locked} onClick={() => act.patch(item.id, { locked: !item.locked })}>{item.locked ? 'glued down' : 'glue it down'}</Word></section>
    </>
  );
}
