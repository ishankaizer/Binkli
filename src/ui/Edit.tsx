/** Everything you can do to the thing you have picked up. */
import { Reorder } from 'framer-motion';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BLENDS, EFFECTS, FX, GROUPS, PLACES, defaults, findEffects, newLayer, somewhere, type GroupId, type Layer, type Params, type Where } from '../fx';
import { RAMPS } from '../fx/ramp';
import { loadFont } from '../fonts';
import { COATS, CUTS, type Finish } from '../gl/finish';
import { MAT, MATERIALS } from '../gl/materials';
import { PAPER_PRESETS, PATTERNS, TAPE_PRESETS } from '../gl/stock';
import { FACES, FONTS, type Face } from '../gl/type';
import { loadPic, putAsset } from '../state/assets';
import { warmCutter } from '../state/cut';
import type { Item } from '../state/doc';
import { act, followers, useStore } from '../state/store';
import { Choice, Few, Head, Label, Paint, RampBar, Slider, Word } from './bits';
import { lettering } from './engine';
import { FxThumb, ItemThumb, StepThumb, layerName } from './Thumbs';

const set = useStore.getState;
type Tab = 'words' | 'stuff' | 'effects' | 'edges' | 'arrange';
let lastTab: Tab = 'effects', lastGroup: GroupId = 'basics', lastFace: Face = 'chunky';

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

const setStack = (id: string, f: (s: Layer[]) => Layer[], tag?: string) => act.look(id, (i) => ({ stack: f(i.stack) }), tag);
const rnd = (a: number, b: number, s = 1) => Math.round((a + Math.random() * (b - a)) / s) * s;
/** Shake one effect's settings, staying in the tasteful middle of each range. */
function shake(l: Layer): Params {
  const e = FX.get(l.fx)!, p: Params = { ...l.params };
  for (const [k, d] of Object.entries(e.params)) if (d.t === 'num') { const r = (d.max - d.min) * 0.32; p[k] = Math.min(d.max, Math.max(d.min, rnd(d.def - r, d.def + r, d.step ?? 1))); } else if (d.t === 'pick') p[k] = rnd(0, d.options.length - 1); else if (d.t === 'ramp') p[k] = RAMPS[rnd(0, RAMPS.length - 1)].v; else if (d.t === 'ink') p[k] = ['#1b1a22', '#ff4a30', '#2f49d1', '#1f8f5f', '#ff7db8', '#ffc21f', '#7c5cd6', '#f4efe2'][rnd(0, 7)];
  return p;
}

const SAYS: Partial<Record<GroupId, string>> = { basics: 'the everyday ones: light, colour, blur, grain', blur: 'every way to lose focus', colour: 'change what the colours are', print: 'dots, lines and ink on paper', craft: 'as if somebody made it', text: 'pictures built out of letters and symbols', glitch: 'screens, tapes and broken files', bend: 'push the picture out of shape', light: 'glows, flares and flashes', wear: 'what time does to paper and film' };
export function EffectsTab({ item }: { item: Item }) {
  const [open, setOpen] = useState<string | null>(item.stack.at(-1)?.id ?? null), lately = useStore((s) => s.lately), [hint, setHint] = useState<string | null>(null), [keep, setKeep] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupId>(lastGroup); const [q, setQ] = useState(''); const dq = useDeferredValue(q.trim());
  const layer = item.stack.find((l) => l.id === open) ?? null, e = layer ? FX.get(layer.fx) : null, lid = layer?.id ?? null;
  const list = useMemo(() => (dq ? findEffects(dq) : EFFECTS.filter((x) => x.group === group || x.also?.includes(group))), [dq, group]);
  const patch = (p: Partial<Layer>, tag?: string) => layer && setStack(item.id, (s) => s.map((l) => (l.id === layer.id ? { ...l, ...p } : l)), tag);
  const hover = (id: string | null) => { setHint(id ? FX.get(id)?.what ?? null : null); set().set({ preview: id ? { ids: followers(item.id), stack: [...item.stack, newLayer(id)] } : null }); };
  useEffect(() => () => set().set({ preview: null, aim: null }), []);
  useEffect(() => { set().set({ aim: lid }); }, [lid]);
  const add = (id: string) => { const l = newLayer(id); set().set({ preview: null }); setHint(null); act.used(id); setStack(item.id, (s) => [...s, l]); setOpen(l.id); document.querySelector('.panel-in')?.scrollTo({ top: 0, behavior: 'smooth' }); };
  const surprise = () => { const n = rnd(1, 3), pool = [...EFFECTS].sort(() => Math.random() - 0.5), used = new Set<string>(), s: Layer[] = []; for (const x of pool) { if (used.has(x.group) || s.length >= n || x.group === 'basics' || x.group === 'blur') continue; used.add(x.group); const l = newLayer(x.id); s.push({ ...l, params: shake(l) }); } setStack(item.id, () => s); setOpen(s.at(-1)?.id ?? null); };
  const saveIt = () => { const name = (keep ?? '').trim(); if (!name) return; act.saveRecipe({ id: crypto.randomUUID(), name, note: item.stack.filter((l) => l.on).map(layerName).join(' + ').toLowerCase(), mood: 'mine', steps: [], stack: structuredClone(item.stack) }); setKeep(null); set().say(`saved. find "${name}" in recipes`); };
  return (
    <>
      {item.stack.length > 0 && (
        <section className="stack">
          <Reorder.Group axis="x" values={item.stack} onReorder={(s) => setStack(item.id, () => s, `order`)} className="film" layoutScroll>
            {item.stack.map((l, i) => (
              <Reorder.Item key={l.id} value={l} className="frame" data-on={l.id === open} data-off={!l.on} onClick={() => setOpen(l.id)} whileDrag={{ scale: 1.08, zIndex: 3 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }} tabIndex={0} role="button" title={layerName(l)} aria-label={`${layerName(l)}, step ${i + 1}`} onKeyDown={(k) => k.key === 'Enter' && setOpen(l.id)}>
                <StepThumb it={item} n={i + 1} />
              </Reorder.Item>
            ))}
          </Reorder.Group>
          {layer && e && (
            <div className="layer" key={layer.id}>
              <header><h3>{e.name}</h3>{e.what && <p className="aside">{e.what}</p>}<div><Word onClick={() => patch({ on: !layer.on })} title="on / off">{layer.on ? 'hide' : 'show'}</Word><Word onClick={() => patch({ params: shake(layer) })} title="random settings">shake</Word><Word onClick={() => patch({ params: defaults(e), mix: 100, blend: 0, where: undefined })}>reset</Word><Word tone="var(--red)" onClick={() => { setStack(item.id, (s) => s.filter((l) => l.id !== layer.id)); setOpen(item.stack.filter((l) => l.id !== layer.id).at(-1)?.id ?? null); }}>bin</Word></div></header>
              {Object.entries(e.params).map(([k, d]) => { const v = layer.params[k] ?? d.def, ch = (x: number | string) => patch({ params: { ...layer.params, [k]: x } }, `p:${layer.id}:${k}`);
                return d.t === 'num' ? <Slider key={k} label={d.label} min={d.min} max={d.max} step={d.step} pow={d.pow} def={d.def} value={Number(v)} onChange={ch} /> : d.t === 'ink' ? <Paint key={k} label={d.label} value={String(v)} onChange={ch} /> : d.t === 'ramp' ? <RampBar key={k} label={d.label} value={String(v)} onChange={ch} /> : d.t === 'pick' ? <Choice key={k} label={d.label} options={d.options} value={Number(v)} onChange={ch} /> : <label key={k} className="field"><span>{d.label}</span><input value={String(v)} maxLength={80} onChange={(x) => ch(x.target.value)} /></label>; })}
              <Slider label="how much" min={0} max={100} def={100} value={layer.mix} onChange={(mix) => patch({ mix }, `mix:${layer.id}`)} suffix="%" />
              <Spot w={layer.where} photo={!!item.src} onChange={(where, tag) => patch({ where }, tag && `${tag}:${layer.id}`)} />
              <label className="field pick"><span>mixed in as</span><select value={layer.blend} onChange={(x) => patch({ blend: Number(x.target.value) })}>{BLENDS.map((b, i) => <option key={b} value={i}>{b}</option>)}</select></label>
            </div>
          )}
          {keep === null ? <div className="words"><Word onClick={() => setKeep('')}>save as a recipe</Word><Word onClick={() => { setStack(item.id, () => []); setOpen(null); }}>take it all off</Word></div>
            : <form className="field" onSubmit={(x) => { x.preventDefault(); saveIt(); }}><span>call it</span><input autoFocus value={keep} maxLength={28} aria-label="recipe name" placeholder="my look" onChange={(x) => setKeep(x.target.value)} onKeyDown={(x) => x.key === 'Escape' && setKeep(null)} /><Word onClick={saveIt} disabled={!keep.trim()}>save</Word></form>}
        </section>
      )}
      <section>
        <div className="find"><input type="search" value={q} onChange={(x) => setQ(x.target.value)} placeholder={`search ${EFFECTS.length} effects`} aria-label="find an effect" /><Word onClick={surprise}>surprise me</Word></div>
        {!dq && lately.length > 0 && <div className="lately"><span>lately</span>{lately.slice(0, 4).map((id) => { const x = FX.get(id); return x && <Word key={id} onClick={() => add(id)}>{x.name}</Word>; })}</div>}
        {!dq && <nav className="groups" aria-label="kinds of effect">{GROUPS.map((g) => <Word key={g.id} on={g.id === group} onClick={() => { setGroup(g.id); lastGroup = g.id; }}>{g.name}</Word>)}</nav>}
        <p className="aside hint" aria-live="off">{hint ?? (dq ? `${list.length} found` : SAYS[group])}</p>
        <div className="grid fxs">{list.map((x) => <FxThumb key={x.id} e={x} it={item} onPick={() => add(x.id)} onHover={(on) => hover(on ? x.id : null)} />)}</div>
        {dq && !list.length && <p className="aside">nothing called that. yet.</p>}
      </section>
    </>
  );
}
/** Which part of the picture the effect lands on. Spot, band and side can also be dragged on the picture itself. */
function Spot({ w, photo, onChange }: { w?: Where; photo: boolean; onChange: (w: Where | undefined, tag?: string) => void }) {
  const on = w?.on ?? 0, put = (p: Partial<Where>, tag: string) => onChange({ ...(w ?? somewhere(0)), ...p }, tag);
  const opts = PLACES.map((n, i) => ({ n, i })).filter(({ i }) => photo || (i !== 4 && i !== 5));
  return <div className="where"><div className="choice" role="group" aria-label="where"><span>where</span><div>{opts.map(({ n, i }) => <Word key={n} on={i === on} onClick={() => onChange(i ? { ...somewhere(i), ...(w ? { x: w.x, y: w.y, inv: false } : {}), on: i, ...(i > 5 ? { size: 50, soft: 40 } : {}) } : undefined)}>{n}</Word>)}</div></div>
    {on > 0 && on < 4 && <p className="aside">drag the marker on the picture to place it</p>}
    {on > 0 && on !== 3 && on !== 4 && on !== 5 && <Slider label={on > 5 ? 'counts from' : 'how big'} min={2} max={on > 5 ? 98 : 150} def={45} value={w!.size} onChange={(size) => put({ size }, 'wsize')} />}
    {on > 0 && on !== 4 && on !== 5 && <Slider label="soft edge" min={0} max={100} def={60} value={w!.soft} onChange={(soft) => put({ soft }, 'wsoft')} />}
    {(on === 2 || on === 3) && <Slider label="tilt" min={-180} max={180} def={0} value={w!.angle} onChange={(angle) => put({ angle }, 'wang')} suffix="°" />}
    {on > 0 && on < 4 && <Word on={w!.inv} onClick={() => onChange({ ...w!, inv: !w!.inv })}>everywhere but there</Word>}</div>;
}

export function EdgesTab({ item, line }: { item: Item; line?: boolean }) {
  const f = item.finish, put = (p: Partial<Finish>, tag?: string) => act.look(item.id, (i) => ({ finish: { ...i.finish, ...p } }), tag);
  const plain = { ...item, stack: [], rot: 0 };
  const cuttable = !!item.src && !line, tool = useStore((s) => s.tool);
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

const FLAT = { bend: 0, wave: 0, swell: 0, rise: 0, slant: 0, tall: 0, jumble: 0 };
const SHAPES: [string, Partial<typeof FLAT>][] = [['straight', {}], ['rainbow', { bend: 70 }], ['smile', { bend: -60 }], ['flag', { wave: 70 }], ['fish-eye', { swell: 75 }], ['bow tie', { swell: -70 }], ['uphill', { rise: 45, slant: 20 }], ['tower', { tall: 120 }], ['ransom', { jumble: 60 }], ['full circle', { bend: 100 }]];
function WordsTab({ item }: { item: Item }) {
  const [face, setFace] = useState<Face>(FONTS.find((f) => f.id === item.text?.font)?.kind ?? lastFace);
  const t = item.text!, put = (p: Partial<typeof t>, tag?: string) => act.patch(item.id, (i) => ({ text: { ...i.text!, ...p } }), tag); const m = MAT.get(t.mat) ?? MATERIALS[0]; const ref = useRef<HTMLTextAreaElement>(null);
  const bit = [...t.value.replace(/\s/g, '')].slice(0, 2).join('') || 'Aa';
  return (
    <>
      <section><textarea id="words-input" ref={ref} className="write" rows={2} value={t.value} maxLength={240} spellCheck={false} aria-label="your words" onChange={(e) => put({ value: e.target.value }, 'value')} /></section>
      <section><Head>made of</Head><div className="grid mats"><Few n={12} of="materials">{MATERIALS.map((x) => { const l = lettering(bit, x.id, t.font); return <button key={x.id} type="button" className="thing" aria-pressed={x.id === t.mat} onClick={() => put({ mat: x.id, c1: x.inks[0], c2: x.inks[1] })}><ItemThumb it={l} px={170} /><b>{x.name}</b></button>; })}</Few></div>
        <Paint label={m.labels?.[0] ?? 'colour'} value={t.c1} onChange={(c1) => put({ c1 }, 'c1')} />{m.labels?.[1] && <Paint label={m.labels[1]} value={t.c2} onChange={(c2) => put({ c2 }, 'c2')} />}</section>
      <section><Head>lettering</Head><div className="words">{FACES.map((f) => <Word key={f.id} on={f.id === face} onClick={() => { setFace(f.id); lastFace = f.id; }}>{f.name}</Word>)}</div>
        <div className="faces">{FONTS.filter((f) => f.kind === face).map((f) => <button key={f.id} type="button" className="face" aria-pressed={f.id === t.font} style={{ fontFamily: f.css, fontWeight: f.weight ?? 400, fontSize: `${(f.k ?? 1) * 1.55}rem` }} onClick={() => void loadFont(f.id).then(() => put({ font: f.id }))}>{f.name}</button>)}</div></section>
      <section><Head>shape</Head><div className="words">{SHAPES.map(([n, p]) => <Word key={n} onClick={() => put({ ...FLAT, ...p })}>{n}</Word>)}</div>
        <Slider label="arch" min={-100} max={100} def={0} value={t.bend} onChange={(bend) => put({ bend }, 'bend')} /><Slider label="wave" min={-100} max={100} def={0} value={t.wave ?? 0} onChange={(wave) => put({ wave }, 'wave')} /><Slider label="swell" min={-100} max={100} def={0} value={t.swell ?? 0} onChange={(swell) => put({ swell }, 'swell')} /><Slider label="climb" min={-100} max={100} def={0} value={t.rise ?? 0} onChange={(rise) => put({ rise }, 'rise')} /><Slider label="lean" min={-100} max={100} def={0} value={t.slant ?? 0} onChange={(slant) => put({ slant }, 'slant')} /><Slider label="tall or squat" min={-60} max={200} def={0} value={t.tall ?? 0} onChange={(tall) => put({ tall }, 'tall')} />
        <Slider label="jumble" min={0} max={100} def={0} value={t.jumble} onChange={(jumble) => put({ jumble }, 'jumble')} /><Slider label="letter gaps" min={-20} max={60} def={0} value={t.spacing} onChange={(spacing) => put({ spacing }, 'spacing')} />
        {t.value.includes('\n') && <><Slider label="line gaps" min={60} max={180} def={100} value={t.leading} onChange={(leading) => put({ leading }, 'leading')} /><Choice label="line up" options={['left', 'center', 'right']} value={['left', 'center', 'right'].indexOf(t.align)} onChange={(i) => put({ align: (['left', 'center', 'right'] as const)[i] })} /></>}</section>
    </>
  );
}

function StuffTab({ item }: { item: Item }) {
  if (item.drawing) { const g = item.drawing, put = (p: Partial<typeof g>, tag?: string) => act.patch(item.id, (i) => ({ drawing: { ...i.drawing!, ...p } }), tag), m = MAT.get(g.mat) ?? MATERIALS[0];
    return <section><Head>drawn with</Head><MatGrid value={g.mat} onPick={(x) => put({ mat: x, c1: MAT.get(x)!.inks[0], c2: MAT.get(x)!.inks[1] })} /><Slider label="steady hand" min={0} max={100} def={45} value={g.smooth ?? 0} onChange={(smooth) => put({ smooth }, 'smooth')} /><Slider label="pointed ends" min={0} max={100} def={0} value={Math.round((g.strokes[0]?.taper ?? 0) * 100)} onChange={(v) => put({ strokes: g.strokes.map((k) => ({ ...k, taper: v / 100 })) }, 'taper')} /><Paint label={m.labels?.[0] ?? 'colour'} value={g.c1} onChange={(c1) => put({ c1 }, 'c1')} />{m.labels?.[1] && <Paint label={m.labels[1]} value={g.c2} onChange={(c2) => put({ c2 }, 'c2')} />}</section>; }
  const s = item.stock; if (!s) return null; const put = (p: Partial<typeof s>, tag?: string) => act.patch(item.id, (i) => ({ stock: { ...i.stock!, ...p } }), tag);
  return (
    <section><Head>{item.kind === 'tape' ? 'roll' : 'sheet'}</Head><div className={`grid ${item.kind === 'tape' ? 'rolls' : 'edges'}`}>{(item.kind === 'tape' ? TAPE_PRESETS : PAPER_PRESETS).map((p) => <button key={p.name} type="button" className="thing" aria-pressed={JSON.stringify(p.stock) === JSON.stringify(s)} onClick={() => put(p.stock)}><ItemThumb it={{ ...item, w: item.kind === 'tape' ? 200 : 200, h: item.kind === 'tape' ? 46 : 150, seed: 4, rot: 0, stack: [], stock: p.stock }} px={170} /><b>{p.name}</b></button>)}</div>
      <label className="field pick"><span>pattern</span><select value={s.pattern} onChange={(e) => put({ pattern: Number(e.target.value) })}>{PATTERNS.map((p, i) => <option key={p} value={i}>{p}</option>)}</select></label>
      {(['first colour', 'second colour', 'third colour'] as const).map((l, i) => <Paint key={l} label={l} value={s.c[i]} onChange={(c) => put({ c: s.c.map((x, j) => (j === i ? c : x)) as typeof s.c }, `c${i}`)} />)}
      <Word onClick={() => put({ seed: rnd(1, 90) })}>shuffle the pattern</Word></section>
  );
}
export function MatGrid({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return <div className="grid mats"><Few n={12} of="materials">{MATERIALS.map((x) => { const it: Item = { ...lettering('a', x.id, 'bagel'), kind: 'drawing', text: undefined, w: 200, h: 110, drawing: { mat: x.id, c1: x.inks[0], c2: x.inks[1], strokes: [{ w: 0.14, pts: [0.14, 0.66, 0.2, 0.42, 0.29, 0.27, 0.38, 0.4, 0.42, 0.62, 0.5, 0.75, 0.6, 0.58, 0.66, 0.38, 0.75, 0.27, 0.83, 0.42, 0.87, 0.62] }] } }; return <button key={x.id} type="button" className="thing" aria-pressed={x.id === value} onClick={() => onPick(x.id)}><ItemThumb it={it} px={150} /><b>{x.name}</b></button>; })}</Few></div>;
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

/** Several things picked at once: line them up, or give them all the same look. */
export function EditMany({ items }: { items: Item[] }) {
  const [tab, setTab] = useState<'arrange' | 'effects' | 'edges'>('arrange'), ids = items.map((i) => i.id), main = items.find((i) => i.id === set().sel) ?? items[0];
  const half = (i: Item) => { const r = (i.rot * Math.PI) / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)); return { x: (i.w * c + i.h * s) / 2, y: (i.w * s + i.h * c) / 2 }; };
  const L = Math.min(...items.map((i) => i.x - half(i).x)), R = Math.max(...items.map((i) => i.x + half(i).x)), T = Math.min(...items.map((i) => i.y - half(i).y)), B = Math.max(...items.map((i) => i.y + half(i).y));
  const move = (f: (i: Item) => Partial<Item>) => act.patchAll(ids, f), spread = (a: 'x' | 'y') => { const o = [...items].sort((p, q) => p[a] - q[a]), n = o.length - 1, at = new Map(o.map((i, k) => [i.id, o[0][a] + ((o[n][a] - o[0][a]) * k) / n])); move((i) => ({ [a]: at.get(i.id)! })); };
  return (
    <>
      <nav className="tabs" aria-label="editing">{(['arrange', 'effects', 'edges'] as const).map((t) => <Word key={t} on={t === tab} onClick={() => setTab(t)}>{t}</Word>)}</nav>
      {tab === 'effects' ? <><p className="aside lead">changes land on all {items.length}</p><EffectsTab item={main} /></> : tab === 'edges' ? <EdgesTab item={main} line /> : <>
        <section><Head>{`${items.length} things`}</Head><p className="aside">drag one and they all come. shift-click to add or drop one</p></section>
        <section><Head>line them up</Head><div className="words"><Word onClick={() => move((i) => ({ x: L + half(i).x }))}>left</Word><Word onClick={() => move(() => ({ x: (L + R) / 2 }))}>middle</Word><Word onClick={() => move((i) => ({ x: R - half(i).x }))}>right</Word><Word onClick={() => move((i) => ({ y: T + half(i).y }))}>top</Word><Word onClick={() => move(() => ({ y: (T + B) / 2 }))}>centre</Word><Word onClick={() => move((i) => ({ y: B - half(i).y }))}>bottom</Word></div>
          <div className="words"><Word disabled={items.length < 3} onClick={() => spread('x')}>even gaps across</Word><Word disabled={items.length < 3} onClick={() => spread('y')}>even gaps down</Word><Word onClick={() => move(() => ({ rot: 0 }))}>straighten</Word><Word onClick={() => move((i) => ({ rot: i.rot + rnd(-14, 14) }))}>mess them up</Word></div></section>
        <section><Head>order</Head><div className="words"><Word onClick={() => act.restack(main.id, 'front')}>to the top</Word><Word onClick={() => act.restack(main.id, 'back')}>to the bottom</Word></div><div className="row"><Label onClick={() => act.duplicate()}>duplicate</Label><Label tone="red" onClick={() => act.remove()}>bin them</Label></div></section>
      </>}
    </>
  );
}
