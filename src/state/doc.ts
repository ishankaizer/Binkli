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
  drawing?: { strokes: Stroke[]; mat: string; c1: string; c2: string; smooth?: number };
  stock?: Stock;
  finish: Finish;
  stack: Layer[];
  locked?: boolean;
  /** Automatic subject mask, used by "only the subject" layers. Never cuts anything by itself. */
  subject?: string;
  /* on the drying line */
  name?: string;
  /** Size of the picture as it came in, before any cropping, px. */
  nat?: [number, number];
  /** Has its own look; edits to the rest of the line leave it alone. */
  own?: boolean;
  /** Cut-outs: where along the top the peg grips, 0..1. */
  peg?: number;
  /** Which part survives cropping, 0..1. */
  focus?: [number, number];
}

/** How everything on the line leaves the building. */
export interface Cut { size: string; w: number; h: number; how: 'fill' | 'whole'; mat: string; type: 'small' | 'full' }
export const SIZES: { id: string; name: string; note: string; w: number; h: number }[] = [
  { id: 'same', name: 'as they are', note: 'own sizes', w: 0, h: 0 },
  { id: 'post', name: 'Instagram post', note: '1080 × 1350', w: 1080, h: 1350 },
  { id: 'grid', name: 'Instagram 3:4', note: '1080 × 1440', w: 1080, h: 1440 },
  { id: 'square', name: 'square', note: '1080 × 1080', w: 1080, h: 1080 },
  { id: 'story', name: 'story, reel', note: '1080 × 1920', w: 1080, h: 1920 },
  { id: 'wide', name: 'landscape', note: '1080 × 566', w: 1080, h: 566 },
  { id: 'own', name: 'my own', note: 'any size', w: 1600, h: 1200 },
];
export const CUT0: Cut = { size: 'same', w: 0, h: 0, how: 'fill', mat: '', type: 'small' };

export type PaperKind = 'grid' | 'ruled' | 'dots' | 'plain' | 'kraft' | 'black' | 'blueprint' | 'legal' | 'music' | 'iso' | 'hex' | 'planner' | 'handwriting' | 'ledger' | 'storyboard' | 'newsprint' | 'coldpress' | 'aged' | 'chalkboard' | 'cork' | 'candy' | 'pink' | 'mint' | 'starmap' | 'graph';
export type DeskKind = 'meadow' | 'mat' | 'gingham' | 'collage' | 'felt' | 'custom' | 'tiles' | 'wrap' | 'satin' | 'bricks' | 'cord' | 'oak' | 'arcade' | 'terrazzo';
/** `line` pages are the drying line: a row of photos on string that all get the same treatment. */
export interface Page { id: string; paper: PaperKind; crumple: number; items: Item[]; kind?: 'line'; cut?: Cut }
export interface Doc { pages: Page[]; at: number; desk: DeskKind; deskSrc?: string }

export const PAPERS: { id: PaperKind; name: string }[] = [{ id: 'grid', name: 'grid' }, { id: 'ruled', name: 'ruled' }, { id: 'dots', name: 'dotted' }, { id: 'plain', name: 'plain' }, { id: 'kraft', name: 'kraft' }, { id: 'black', name: 'black' },
  { id: 'blueprint', name: 'blueprint' }, { id: 'legal', name: 'legal pad' }, { id: 'graph', name: 'green graph' }, { id: 'pink', name: 'pink ruled' }, { id: 'mint', name: 'mint grid' }, { id: 'candy', name: 'candy check' }, { id: 'music', name: 'sheet music' }, { id: 'handwriting', name: 'handwriting' }, { id: 'iso', name: 'isometric' }, { id: 'hex', name: 'honeycomb' }, { id: 'planner', name: 'week planner' }, { id: 'ledger', name: 'accounts' }, { id: 'storyboard', name: 'storyboard' }, { id: 'newsprint', name: 'newspaper' }, { id: 'coldpress', name: 'watercolour' }, { id: 'aged', name: 'very old' }, { id: 'cork', name: 'cork board' }, { id: 'chalkboard', name: 'chalkboard' }, { id: 'starmap', name: 'star map' }];
/** The bare colour of each paper, before anything is printed on it. */
export const TONE: Record<PaperKind, [number, number, number]> = {
  grid: [0.968, 0.948, 0.905], ruled: [0.968, 0.948, 0.905], dots: [0.968, 0.948, 0.905], plain: [0.968, 0.948, 0.905], kraft: [0.77, 0.61, 0.43], black: [0.085, 0.083, 0.1],
  blueprint: [0.07, 0.2, 0.5], legal: [0.975, 0.91, 0.55], graph: [0.93, 0.965, 0.905], pink: [0.99, 0.865, 0.885], mint: [0.85, 0.945, 0.9], candy: [0.995, 0.965, 0.955], music: [0.965, 0.935, 0.85], handwriting: [0.985, 0.98, 0.96], iso: [0.95, 0.955, 0.96],
  hex: [0.985, 0.93, 0.79], planner: [0.985, 0.965, 0.935], ledger: [0.93, 0.945, 0.86], storyboard: [0.965, 0.96, 0.945], newsprint: [0.86, 0.835, 0.775], coldpress: [0.98, 0.975, 0.955], aged: [0.86, 0.74, 0.54], cork: [0.74, 0.52, 0.31], chalkboard: [0.105, 0.2, 0.165], starmap: [0.055, 0.065, 0.19],
};
export const DESKS: { id: DeskKind; name: string }[] = [{ id: 'meadow', name: 'meadow' }, { id: 'mat', name: 'cutting mat' }, { id: 'gingham', name: 'picnic cloth' }, { id: 'collage', name: 'yellow scraps' }, { id: 'felt', name: 'blue felt' }, { id: 'custom', name: 'your own' }, { id: 'tiles', name: 'bathroom tiles' }, { id: 'wrap', name: 'bubble wrap' }, { id: 'satin', name: 'quilted satin' }, { id: 'bricks', name: 'toy brick base' }, { id: 'cord', name: 'corduroy' }, { id: 'oak', name: 'oak table' }, { id: 'arcade', name: 'arcade carpet' }, { id: 'terrazzo', name: 'terrazzo' }];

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
