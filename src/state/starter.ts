import { newLayer, somewhere } from '../fx';
import { RAMPS } from '../fx/ramp';
import { MAT } from '../gl/materials';
import { TAPE_PRESETS, PAPER_PRESETS } from '../gl/stock';
import { defaultText, type TextSpec } from '../gl/type';
import { FIN, paper, photo, sticker, tape, words, type DeskKind, type Item, type PaperKind } from './doc';
import { act, here, useStore } from './store';

/** Pictures everybody knows, all out of copyright (or taken by NASA), to play with before you've added your own. */
export const PICTURES: { id: string; name: string; w: number; h: number }[] = [
  { id: 'mona-lisa', name: 'Mona Lisa, Leonardo', w: 960, h: 1431 }, { id: 'ducreux', name: 'the big yawn, Ducreux', w: 960, h: 1248 }, { id: 'great-wave', name: 'The Great Wave, Hokusai', w: 960, h: 645 }, { id: 'pearl-earring', name: 'Girl with a Pearl Earring, Vermeer', w: 960, h: 1137 },
  { id: 'starry-night', name: 'The Starry Night, Van Gogh', w: 960, h: 760 }, { id: 'scream', name: 'The Scream, Munch', w: 960, h: 1191 }, { id: 'astronaut', name: 'an astronaut, NASA', w: 960, h: 960 }, { id: 'vangogh', name: 'Van Gogh, by himself', w: 960, h: 1213 },
  { id: 'hare', name: 'Young Hare, Dürer', w: 960, h: 1061 }, { id: 'sunflowers', name: 'Sunflowers, Van Gogh', w: 960, h: 1211 }, { id: 'blue-marble', name: 'The Blue Marble, NASA', w: 960, h: 961 }, { id: 'kiss', name: 'The Kiss, Klimt', w: 960, h: 963 },
  { id: 'ermine', name: 'Lady with an Ermine, Leonardo', w: 960, h: 1291 }, { id: 'wanderer', name: 'Wanderer above the Sea of Fog, Friedrich', w: 960, h: 1229 }, { id: 'rhino', name: 'The Rhinoceros, Dürer', w: 960, h: 758 }, { id: 'waterlilies', name: 'Water Lilies, Monet', w: 960, h: 922 }, { id: 'adam', name: 'The Creation of Adam, Michelangelo', w: 960, h: 436 },
];
const at = (it: Item, more: Partial<Item>): Item => ({ ...it, ...more });
export const pic = (id: string, x: number, y: number, long: number, more: Partial<Item> = {}) => { const p = PICTURES.find((q) => q.id === id)!; return at(photo(`/art/pictures/${id}.webp`, p.w, p.h, x, y, long), more); };
const stick = (id: string, a: number, x: number, y: number, long: number, rot: number, coat: Item['finish']['coat'] = 'gloss') => at(sticker(`/art/stickers/${id}.webp`, a, x, y, long), { rot, finish: { ...FIN.sticker, coat } });
const say = (v: string, mat: string, font: string, x: number, y: number, em: number, rot = 0, more: Partial<TextSpec> = {}) => { const m = MAT.get(mat)!; return at(words({ ...defaultText(v), mat, font, c1: m.inks[0], c2: m.inks[1], ...more }, x, y, em), { rot }); };
const stuck = (i: number, x: number, y: number, rot: number, w = 210) => at(tape(TAPE_PRESETS[i].stock, x, y, w), { rot });
const map = (n: string) => RAMPS.find((r) => r.name === n)!.v;

export interface Scene { id: string; name: string; paper: PaperKind; desk?: DeskKind; make: () => Item[] }
/** Pages the notebook can open on. Everything on them can be moved, changed or binned. */
export const SCENES: Scene[] = [
  { id: 'weird', name: 'cow in a field', paper: 'grid', desk: 'meadow', make: () => {
    const cow = '/textures/scene-meadow.jpg';
    return [
      at(paper(PAPER_PRESETS[8].stock, 1180, 330), { w: 520, h: 400, rot: 5 }), at(photo(cow, 1600, 1100, 470, 400, 640), { rot: -4 }),
      at(photo(cow, 1600, 1100, 1180, 350, 420), { rot: 7, crop: { x: 0.5, y: 0.08, w: 0.5, h: 0.62 }, w: 330, h: 281, stack: [newLayer('popart', { size: 16, pop: 80 })], finish: { ...FIN.print, cut: 'instant' } }),
      stuck(1, 420, 158, -7, 230), stuck(4, 1240, 178, 11, 200), stick('cat-pink', 0.875, 800, 590, 300, -6), stick('star-face', 0.89, 1430, 610, 230, 12, 'holo'), stick('tomato', 1.016, 215, 770, 210, -11), stick('worm-1', 2.13, 1330, 985, 270, -5, 'glitter'),
      at(words({ ...defaultText('make it'), mat: 'cut', font: 'dyna', c1: '#2f49d1', c2: '#fbfaf5', jumble: 35 }, 560, 800, 170), { rot: -5 }), at(words({ ...defaultText('WEIRD'), mat: 'puffy', font: 'bagel', c1: '#ff4a30', c2: '#ff4a30', jumble: 40 }, 830, 960, 250), { rot: -3 }),
    ]; } },
  { id: 'nap', name: 'monday morning', paper: 'candy', desk: 'gingham', make: () => [
    pic('starry-night', 480, 360, 720, { rot: -5, finish: { ...FIN.torn } }), pic('scream', 1310, 330, 430, { rot: 6, finish: { ...FIN.print, cut: 'instant' }, stack: [newLayer('gradmap', { map: map('peach cobalt') }), newLayer('grain', { amount: 40 })] }),
    stuck(2, 480, 92, 4, 250), stick('ducreux', 0.756, 800, 640, 900, 2), stick('monster-eye', 0.898, 235, 800, 230, -12, 'puffy'), stick('star-face', 0.889, 1465, 905, 210, 14, 'holo'),
    say('five', 'icing', 'bagel', 300, 640, 190, -8, { jumble: 30 }), say('more', 'icing', 'bagel', 1255, 700, 180, 5, { jumble: 30 }), say('minutes', 'balloon', 'climate', 830, 1000, 175, -3, { bend: 18 })] },
  { id: 'moon', name: 'lost in space', paper: 'starmap', desk: 'arcade', make: () => [
    pic('blue-marble', 420, 470, 660, { rot: -8, finish: { ...FIN.print }, stack: [newLayer('halftone', { size: 10, ink: '#2f49d1', paper: '#ffd9ec' })] }), pic('great-wave', 1190, 830, 640, { rot: 5, stack: [newLayer('ascii', { size: 11, glow: 60, behind: 100, punch: 45 })], finish: { ...FIN.print } }),
    stuck(5, 420, 130, -5, 260), stick('astronaut', 0.866, 980, 420, 620, 10, 'holo'), stick('trex', 0.99, 210, 910, 260, -10), stick('nugget', 0.967, 1440, 250, 230, 14, 'puffy'), say('send', 'chrome', 'chango', 640, 860, 170, -8, { bend: 22 }), say('snacks', 'neon', 'shantell', 650, 1020, 170, -5)] },
  { id: 'six', name: 'six mona lisas', paper: 'plain', desk: 'cord', make: () => {
    const fx: [string, ReturnType<typeof newLayer>[]][] = [['ascii', [newLayer('develop', { exposure: 45, lows: 30, sat: 40 }), newLayer('ascii', { size: 14, punch: 40, glow: 60 })]], ['blur + map', [newLayer('blur', { radius: 26 }), newLayer('gradmap', { map: map('sunset') }), newLayer('grain', { amount: 45 })]], ['knitted', [newLayer('develop', { exposure: 28, sat: 25 }), newLayer('knit', { size: 15 })]], ['stained glass', [newLayer('develop', { exposure: 30, sat: 35 }), newLayer('stained', { size: 60 })]], ['only her', [newLayer('gradmap', { map: map('acid') }, { where: { ...somewhere(5) } }), newLayer('develop', { exposure: 22 })]], ['bricks', [newLayer('develop', { exposure: 30, sat: 30 }), newLayer('bricks', { size: 26 })]]];
    const crop = { x: 0.12, y: 0.06, w: 0.76, h: 0.51 };
    return [...fx.flatMap(([n, stack], i) => { const x = 330 + (i % 3) * 470, y = 270 + Math.floor(i / 3) * 520, r = [-3, 2, 4, 3, -4, -2][i]; return [pic('mona-lisa', x, y, 400, { crop, w: 360, h: 360, rot: r, stack, finish: { ...FIN.print } }), say(n, 'label', 'anton', x + 10, y + 218, 52, -r)]; }), stick('monkey-red', 0.966, 1500, 1010, 190, 12), stick('worm-2', 3.28, 110, 560, 240, -70)]; } },
  { id: 'garden', name: 'van gogh’s allotment', paper: 'kraft', desk: 'oak', make: () => [
    at(paper(PAPER_PRESETS[3].stock, 1120, 520), { w: 640, h: 560, rot: -4 }), pic('sunflowers', 1090, 440, 640, { rot: 4, stack: [newLayer('popart', { size: 11, pop: 70 })] }), pic('waterlilies', 420, 330, 560, { rot: -6, stack: [newLayer('ripple', { amount: 45 })], finish: { ...FIN.torn } }),
    stuck(3, 420, 88, 5, 240), stick('vangogh', 0.804, 620, 640, 700, -3), stick('hare', 0.773, 1370, 800, 470, 6, 'puffy'), stick('tomato', 1.016, 190, 830, 230, -14), stick('caterpillar-clown', 1.056, 1460, 250, 220, 12, 'glitter'), say('fresh veg', 'grass', 'bagel', 880, 1000, 190, -4, { bend: 14 })] },
];

/** Set a page up. An empty page is filled; otherwise it goes on a fresh one so nothing gets buried. */
export function fill(s: Scene, first = false) {
  const g = useStore.getState; if (here(g().doc).items.length || here(g().doc).kind) act.fresh();
  g().edit((d) => ({ ...d, ...(first && s.desk ? { desk: s.desk } : {}), pages: d.pages.map((p, i) => (i === d.at ? { ...p, paper: s.paper, items: s.make() } : p)) }), `fill${Math.random()}`); g().set({ drawer: null, sel: null, more: [] });
}
/** A different one from last time. */
export function anyScene(): Scene { let i = Math.floor(Math.random() * SCENES.length); try { const was = Number(localStorage.getItem('binkli-scene') ?? -1); if (i === was) i = (i + 1) % SCENES.length; localStorage.setItem('binkli-scene', String(i)); } catch { /* private window */ } return SCENES[i]; }
export const starterPage = () => SCENES[0].make();
