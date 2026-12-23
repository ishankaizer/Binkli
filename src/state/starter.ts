import { newLayer } from '../fx';
import { TAPE_PRESETS, PAPER_PRESETS } from '../gl/stock';
import { defaultText } from '../gl/type';
import { FIN, paper, photo, sticker, tape, words, type Item } from './doc';

const at = (it: Item, more: Partial<Item>): Item => ({ ...it, ...more });
/** The page the notebook opens on the very first time. Everything on it can be moved, changed or binned. */
export function starterPage(): Item[] {
  const cow = '/textures/scene-meadow.jpg';
  return [
    at(paper(PAPER_PRESETS[8].stock, 1180, 330), { w: 520, h: 400, rot: 5 }),
    at(photo(cow, 1600, 1100, 470, 400, 640), { rot: -4 }),
    at(photo(cow, 1600, 1100, 1180, 350, 420), { rot: 7, crop: { x: 0.5, y: 0.08, w: 0.5, h: 0.62 }, w: 330, h: 281, stack: [newLayer('popart', { size: 16, pop: 80 })], finish: { ...FIN.print, cut: 'instant' } }),
    at(tape(TAPE_PRESETS[1].stock, 420, 158), { rot: -7 }),
    at(tape(TAPE_PRESETS[4].stock, 1240, 178, 200), { rot: 11 }),
    at(sticker('/art/stickers/cat-pink.webp', 0.875, 800, 590, 300), { rot: -6 }),
    at(sticker('/art/stickers/star-face.webp', 0.89, 1430, 610, 230), { rot: 12, finish: { ...FIN.sticker, coat: 'holo' } }),
    at(sticker('/art/stickers/tomato.webp', 1.016, 215, 770, 210), { rot: -11, finish: { ...FIN.sticker, coat: 'gloss' } }),
    at(sticker('/art/stickers/worm-1.webp', 2.13, 1330, 985, 270), { rot: -5, finish: { ...FIN.sticker, coat: 'glitter' } }),
    at(words({ ...defaultText('make it'), mat: 'cut', font: 'dyna', c1: '#2f49d1', c2: '#fbfaf5', jumble: 35 }, 560, 800, 170), { rot: -5 }),
    at(words({ ...defaultText('WEIRD'), mat: 'puffy', font: 'bagel', c1: '#ff4a30', c2: '#ff4a30', jumble: 40 }, 830, 960, 250), { rot: -3 }),
  ];
}
