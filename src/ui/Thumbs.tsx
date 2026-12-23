import { useMemo, useRef, type ReactNode } from 'react';
import { FX, newLayer, type Effect, type Layer } from '../fx';
import type { Tex } from '../gl/core';
import type { Board } from '../gl/board';
import type { Item, PaperKind, DeskKind } from '../state/doc';
import { act } from '../state/store';
import { desk } from './Desk';
import { useRender } from './engine';

const dims = (it: Item, px: number) => { const k = px / Math.max(it.w, it.h); return [Math.max(8, Math.round(it.w * k)), Math.max(8, Math.round(it.h * k))] as const; };
export const pixKey = (it: Item) => JSON.stringify([it.src, it.mask, it.crop, it.text, it.drawing, it.stock, Math.round((it.w / it.h) * 50)]);
/** Run a stack over an item's own pixels, small. Effect detail is coarsened so it still reads. */
async function tiny(b: Board, it: Item, stack: Layer[], px: number): Promise<Tex> {
  await b.load([it]); const [w, h] = dims(it, px); const base = b.content(it, w, h); b.fx.coarse = 2.1;
  const out = b.fx.stack(stack, base, it.seed); b.fx.coarse = 1; if (out !== base) b.core.release(base); return out;
}
/** How the item looks after the first `n` layers: the frames of the film strip. */
export function StepThumb({ it, n }: { it: Item; n: number }) {
  const s = it.stack.slice(0, n), ref = useRender(`s|${pixKey(it)}|${JSON.stringify(s.map(({ id: _, ...r }) => r))}`, (b) => tiny(b, it, s, 200));
  return <canvas ref={ref} />;
}
export function FxThumb({ e, it, onPick, onHover }: { e: Effect; it: Item; onPick: () => void; onHover: (on: boolean) => void }) {
  const l = useMemo(() => newLayer(e.id), [e]);
  const ref = useRender(`f|${e.id}|${pixKey(it)}`, (b) => tiny(b, it, [l], 190));
  return <button type="button" className="fx" data-fx={e.id} onClick={onPick} onPointerEnter={(p) => p.pointerType === 'mouse' && onHover(true)} onPointerLeave={(p) => p.pointerType === 'mouse' && onHover(false)}><span className="snap"><canvas ref={ref} /></span><b>{e.name}</b></button>;
}
export function StackThumb({ k, it, stack }: { k: string; it: Item; stack: Layer[] }) {
  const ref = useRender(`r|${k}|${pixKey(it)}`, (b) => tiny(b, it, stack, 220)); return <canvas ref={ref} />;
}
/** Any item, fully finished, on transparent. */
export function ItemThumb({ it, px = 200, k }: { it: Item; px?: number; k?: string }) {
  const ref = useRender(k ?? `i|${px}|${JSON.stringify([pixKey(it), it.finish, it.seed, it.stack.map((l) => [l.fx, l.on, l.mix, l.blend, l.params])])}`, async (b) => { await b.load([it]); return b.flat(it, px); });
  return <canvas ref={ref} />;
}
export function Swatch({ kind, paper, desk: d, src }: { kind: 'paper' | 'desk'; paper: PaperKind; desk: DeskKind; src?: string }) {
  const ref = useRender(`w|${kind}|${kind === 'paper' ? paper : `${d}|${src ?? ''}`}`, async (b) => {
    const s = d === 'meadow' ? '/textures/scene-meadow.jpg' : d === 'collage' ? '/textures/paper-torn-collage.jpg' : d === 'custom' ? src : undefined; if (kind === 'desk' && s) await b.texture(s);
    return b.swatch({ id: 'aa', paper, crumple: 45, items: [] }, d, src, kind, 240, 170);
  });
  return <canvas ref={ref} />;
}
/** Something on a sheet: tap to stick it on the page, or peel it off and put it exactly where you want. */
export function Peel({ make, children, name, className = '' }: { make: () => Item; children: ReactNode; name: string; className?: string }) {
  const gone = useRef(false);
  return (
    <button type="button" className={`peel ${className}`} aria-label={`add ${name}`} title={name}
      onPointerDown={(e) => {
        gone.current = false; if (e.button) return; const x = e.clientX, y = e.clientY; const touch = e.pointerType === 'touch';
        const mv = (m: PointerEvent) => { const dx = m.clientX - x, dy = m.clientY - y; if (Math.hypot(dx, dy) < (touch ? 14 : 7)) return; stop(); gone.current = true; desk.carry(make(), m); };
        const stop = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
        addEventListener('pointermove', mv); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
      }}
      onDragStart={(e) => e.preventDefault()}
      onClick={() => { if (gone.current) return; const c = desk.centre(); act.add({ ...make(), x: c.x, y: c.y }); }}>
      {children}
    </button>
  );
}
export const layerName = (l: Layer) => FX.get(l.fx)?.name ?? l.fx;
