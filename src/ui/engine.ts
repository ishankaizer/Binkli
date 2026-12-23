import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Board } from '../gl/board';
import type { Tex } from '../gl/core';
import { MAT } from '../gl/materials';
import { defaultText } from '../gl/type';
import { words, type Item } from '../state/doc';

export const BoardCtx = createContext<Board | null>(null);
export const useBoard = () => useContext(BoardCtx);

/* Little renders are queued a few per frame so opening a drawer never hitches the desk. */
type Job = () => void;
const queue: { key: object; job: Job }[] = [];
let running = 0;
const pump = () => {
  running = 0;
  const t = performance.now();
  while (queue.length && performance.now() - t < 7) queue.shift()!.job();
  if (queue.length) running = requestAnimationFrame(pump);
};
export function enqueue(job: Job): () => void {
  const e = { key: {}, job };
  queue.push(e);
  if (!running) running = requestAnimationFrame(pump);
  return () => { const i = queue.indexOf(e); if (i >= 0) queue.splice(i, 1); };
}

const cache = new Map<string, ImageData>();
/** Draws an engine render into a DOM canvas, cached by key. `make` must return a texture we may release. */
export function useRender(key: string | null, make: (b: Board) => Tex | Promise<Tex>) {
  const board = useBoard();
  const ref = useRef<HTMLCanvasElement>(null);
  const mk = useRef(make);
  mk.current = make;
  useEffect(() => {
    if (!board || !key) return;
    let dead = false;
    const paint = (d: ImageData) => { const c = ref.current; if (!c || dead) return; c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0); c.dataset.on = '1'; };
    const hit = cache.get(key);
    if (hit) { paint(hit); return; }
    let cancel = () => {}; const go = () => { cancel = enqueue(() => {
      void (async () => {
        try {
          const t = await mk.current(board);
          const d = board.core.read(t); board.core.release(t);
          if (cache.size > 700) cache.delete(cache.keys().next().value as string);
          cache.set(key, d); paint(d);
        } catch (e) { console.warn('render', e); }
      })();
    }); };
    /* nothing is drawn until it is about to be seen: there are over a hundred effects */
    const c = ref.current; if (!c) return; const eye = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { eye.disconnect(); go(); } }, { rootMargin: '260px' }); eye.observe(c.parentElement ?? c);
    return () => { dead = true; eye.disconnect(); cancel(); };
  }, [board, key]);
  return ref;
}

export function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const l = matchMedia(q); const f = () => setM(l.matches); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}

/** A throwaway text item, for rendering interface lettering with the same engine as the page. */
export function lettering(value: string, mat: string, font: string, c1?: string, c2?: string): Item {
  const m = MAT.get(mat)!;
  return { ...words({ ...defaultText(value), mat, font, c1: c1 ?? m.inks[0], c2: c2 ?? m.inks[1] }, 0, 0, 100), rot: 0, seed: value.length * 7 };
}
