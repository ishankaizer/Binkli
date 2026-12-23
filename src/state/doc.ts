import type { Layer } from '../fx';
import type { Finish } from '../gl/finish';
import type { Stock } from '../gl/stock';
import type { Stroke, TextSpec } from '../gl/type';
import { layoutText } from '../gl/type';

export const PAGE_W = 1600, PAGE_H = 1120;

export interface Crop { x: number; y: number; w: number; h: number }
/** Everything on a page is one of these. x/y is the centre, w/h the content (before its border), in page units. */
export interface Item {
  id: string;
  kind: 'photo' | 'sticker' | 'text' | 'drawing' | 'tape' | 'paper';
  x: number; y: number; w: number; h: number; rot: number; flip: boolean;
  seed: number;
  src?: string;
  /** Alpha mask asset from "cut it out" / the scissors. */
  mask?: string;
  crop?: Crop;
  text?: TextSpec;
  em?: number;
  drawing?: { strokes: Stroke[]; mat: string; c1: string; c2: string };
  stock?: Stock;
  finish: Finish;
  stack: Layer[];
  locked?: boolean;
}

export type PaperKind = 'grid' | 'ruled' | 'dots' | 'plain' | 'kraft' | 'black';
export type DeskKind = 'meadow' | 'mat' | 'gingham' | 'collage' | 'felt' | 'custom';
export interface Page { id: string; paper: PaperKind; crumple: number; items: Item[] }
export interface Doc { pages: Page[]; at: number; desk: DeskKind; deskSrc?: string }

export const PAPERS: { id: PaperKind; name: string }[] = [{ id: 'grid', name: 'grid' }, { id: 'ruled', name: 'ruled' }, { id: 'dots', name: 'dotted' }, { id: 'plain', name: 'plain' }, { id: 'kraft', name: 'kraft' }, { id: 'black', name: 'black' }];
export const DESKS: { id: DeskKind; name: string }[] = [{ id: 'meadow', name: 'meadow' }, { id: 'mat', name: 'cutting mat' }, { id: 'gingham', name: 'picnic cloth' }, { id: 'collage', name: 'yellow scraps' }, { id: 'felt', name: 'blue felt' }, { id: 'custom', name: 'your own' }];

export const uid = () => crypto.randomUUID();
const seed = () => Math.floor(Math.random() * 1000);
const tilt = (n: number) => (Math.random() - 0.5) * 2 * n;

export const FIN = {
  print: { cut: 'print', coat: 'gloss', border: 5, colour: '#faf7ef', round: 0 } as Finish,
  sticker: { cut: 'sticker', coat: 'gloss', border: 4, colour: '#ffffff', round: 0 } as Finish,
  bare: { cut: 'bare', coat: 'paper', border: 4, colour: '#ffffff', round: 0 } as Finish,
  torn: { cut: 'torn', coat: 'paper', border: 5, colour: '#faf7ef', round: 0 } as Finish,
};

const base = (x: number, y: number, w: number, h: number, t: number) => ({ id: uid(), x, y, w, h, rot: tilt(t), flip: false, seed: seed(), stack: [] as Layer[] });
export const photo = (src: string, pw: number, ph: number, x: number, y: number, long = 420): Item => {
  const k = long / Math.max(pw, ph);
  return { ...base(x, y, pw * k, ph * k, 5), kind: 'photo', src, finish: { ...FIN.print } };
};
export const sticker = (src: string, aspect: number, x: number, y: number, long = 210): Item =>
  ({ ...base(x, y, aspect > 1 ? long : long * aspect, aspect > 1 ? long / aspect : long, 14), kind: 'sticker', src, finish: { ...FIN.sticker } });
export const tape = (stock: Stock, x: number, y: number, w = 230): Item => ({ ...base(x, y, w, 46, 12), kind: 'tape', stock, finish: { ...FIN.bare } });
export const paper = (stock: Stock, x: number, y: number): Item => ({ ...base(x, y, 420, 320, 6), kind: 'paper', stock, finish: { ...FIN.torn } });
export const words = (text: TextSpec, x: number, y: number, em = 150): Item => fitText({ ...base(x, y, 10, 10, 4), kind: 'text', text, em, finish: { ...FIN.bare } });
export function fitText(it: Item): Item {
  if (!it.text) return it;
  const l = layoutText(it.text), em = it.em ?? 150;
  return { ...it, em, w: l.w * em, h: l.h * em };
}
export const cloneItem = (it: Item, d = 28): Item => ({ ...structuredClone(it), id: uid(), x: it.x + d, y: it.y + d, stack: it.stack.map((l) => ({ ...structuredClone(l), id: uid() })) });
export const blankPage = (paperKind: PaperKind = 'grid', crumple = 45): Page => ({ id: uid(), paper: paperKind, crumple, items: [] });
