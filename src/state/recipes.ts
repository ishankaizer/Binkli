import { newLayer, somewhere, type Layer, type Where } from '../fx';
import { RAMPS } from '../fx/ramp';
type R = [fx: string, params?: Record<string, number | string>, mix?: number, blend?: number, where?: Partial<Where>];
export type Mood = 'soft' | 'film' | 'print' | 'screen' | 'made' | 'strange';
export const MOODS: { id: Mood | 'mine'; name: string }[] = [{ id: 'mine', name: 'yours' }, { id: 'soft', name: 'everyday' }, { id: 'film', name: 'film' }, { id: 'print', name: 'printed' }, { id: 'screen', name: 'on a screen' }, { id: 'made', name: 'handmade' }, { id: 'strange', name: 'very strange' }];
export interface Recipe { id: string; name: string; note: string; mood: Mood | 'mine'; folder?: string; steps: R[]; /** saved ones keep their layers whole */ stack?: Layer[] }
const g = (n: string) => RAMPS.find((r) => r.name === n)!.v;
export const RECIPES: Recipe[] = [
  /* gentle enough for a whole holiday's worth of photos */
  { id: 'soft-sunday', name: 'soft sunday', note: 'warm, faded, a little grain', mood: 'soft', steps: [['develop', { exposure: 10, contrast: -6, warmth: 22, fade: 26, sat: 2 }], ['dream', { amount: 28, radius: 50 }], ['grain', { amount: 24 }]] },
  { id: 'clean-white', name: 'clean white', note: 'bright, crisp, nothing showing off', mood: 'soft', steps: [['develop', { exposure: 20, contrast: 12, highs: -18, lows: 32, warmth: 2, sat: 6 }], ['sharpen', { amount: 22 }]] },
  { id: 'peach-skin', name: 'peach', note: 'pink-gold light on everything', mood: 'soft', steps: [['develop', { exposure: 12, contrast: 4, warmth: 30, tint: 12, sat: 6, fade: 12 }], ['gradmap', { map: g('faded print') }, 30, 4], ['grain', { amount: 16 }]] },
  { id: 'cold-swim', name: 'cold swim', note: 'blue shadows, quiet colours', mood: 'soft', steps: [['develop', { exposure: 4, contrast: 14, warmth: -28, sat: -14, fade: 18 }], ['vignette', { amount: 24, size: 80 }], ['grain', { amount: 20 }]] },
  { id: 'portrait', name: 'blurry background', note: 'finds the subject, blurs the rest', mood: 'soft', steps: [['lens', { radius: 34, glow: 70 }, 100, 0, { on: 5 }], ['develop', { exposure: 6, contrast: 10, warmth: 8 }]] },
  { id: 'spotlight', name: 'only you', note: 'subject in colour, world in grey', mood: 'soft', steps: [['mono', { contrast: 18 }, 100, 0, { on: 5 }], ['develop', { sat: 16, contrast: 12 }, 100, 0, { on: 4 }]] },
  { id: 'blurmap', name: 'blur + gradient map', note: 'melted into sunset colours', mood: 'soft', steps: [['blur', { radius: 28 }], ['gradmap', { map: g('sunset') }], ['grain', { amount: 30 }]] },
  { id: 'coffee', name: 'flat white', note: 'browns and creams only', mood: 'soft', steps: [['mono', { filter: 2, contrast: 12, tone: 70 }, 80], ['develop', { fade: 22, exposure: 8 }], ['grain', { amount: 22 }]] },
  /* film */
  { id: 'sausage-dog-days', name: 'sausage dog days', note: 'found in a shoebox, 1974', mood: 'film', folder: 'dachshund', steps: [['develop', { warmth: 45, fade: 30, sat: -8, contrast: 10 }], ['leak', { amount: 60 }], ['dust', { dust: 60, scratch: 55 }], ['grain', { amount: 42 }]] },
  { id: 'disposable', name: 'disposable camera', note: 'left at the bar, handed back empty', mood: 'film', steps: [['flash', { amount: 62, redeye: 20 }], ['crossprocess', { amount: 45 }], ['grain', { amount: 46, size: 2.5, colour: 1 }]] },
  { id: 'night-bus', name: 'night bus', note: 'halos round every lamp', mood: 'film', steps: [['develop', { exposure: -8, contrast: 26, warmth: -14, sat: 12 }], ['dream', { tint: '#ff5a3c', amount: 70, radius: 40, catch: 62 }], ['grain', { amount: 44 }]] },
  { id: 'noir', name: 'private detective', note: 'it was raining. it always is', mood: 'film', steps: [['mono', { filter: 1, contrast: 58 }], ['vignette', { amount: 70, size: 52 }], ['grain', { amount: 50 }], ['dust', { dust: 20, scratch: 35, hair: 15 }]] },
  { id: 'pink-forest', name: 'pink forest', note: 'infrared film, big sky', mood: 'film', steps: [['infrared', {}], ['develop', { contrast: 18, warmth: -10 }], ['grain', { amount: 28 }]] },
  { id: 'aura', name: 'aura reading', note: 'you have a very loud soul', mood: 'film', steps: [['aura', { amount: 80, soft: 60 }], ['grain', { amount: 26 }]] },
  { id: 'negative', name: 'the negatives', note: 'held up to the window', mood: 'film', steps: [['invert', { film: 1 }], ['dust', { dust: 40, scratch: 30, hair: 30 }], ['grain', { amount: 25 }]] },
  { id: 'star-power', name: 'star power', note: 'shot through a sequin', mood: 'film', steps: [['develop', { contrast: 22, sat: 16 }], ['sparkle', { amount: 55, length: 130, catch: 84, tint: 45 }], ['dream', { amount: 22 }]] },
  /* print */
  { id: 'corner-shop', name: 'corner shop comic', note: 'fat dots, loud ink, bad registration', mood: 'print', folder: 'strawberry', steps: [['popart', { size: 13, pop: 75 }], ['prism', { amount: 7 }, 70], ['newsclip', { age: 25, ghost: 10 }, 35, 1]] },
  { id: 'gig-poster', name: 'gig poster', note: 'two inks, one night only', mood: 'print', folder: 'star-horse', steps: [['develop', { contrast: 45, exposure: 5 }], ['riso', { ink1: '#ff3d8b', ink2: '#1c2fb8', size: 8, slip: 12 }], ['fold', { cols: 1, rows: 2, wear: 60 }]] },
  { id: 'photocopier-hell', name: 'photocopier hell', note: 'a copy of a copy of a copy', mood: 'print', folder: 'fragile', steps: [['photocopy', { generations: 80, streaks: 65, dark: 56 }], ['slice', { slices: 9, amount: 14, split: 0 }], ['crumple', { amount: 45 }]] },
  { id: 'banknote', name: 'legal tender', note: 'not actually legal', mood: 'print', steps: [['engrave', { size: 9, bend: 70 }], ['fold', { cols: 2, rows: 1, wear: 35, depth: 40 }]] },
  { id: 'soup-can', name: 'factory print', note: 'same face, four times, slightly off', mood: 'print', steps: [['tiles', { n: 2, slip: 0, hue: 100 }], ['screenprint', { smooth: 16, slip: 11 }, 55], ['develop', { sat: 40, contrast: 20 }]] },
  { id: 'valentine', name: 'love letter', note: 'all hearts, no words', mood: 'print', steps: [['shapes', { size: 20, colour: 1, ink: '#d6214a', paper: '#ffe3ea' }], ['fold', { cols: 1, rows: 1, wear: 20 }]] },
  { id: 'unknown', name: 'signal from space', note: 'white lines on a black record', mood: 'print', steps: [['develop', { contrast: 50, exposure: 12 }], ['ridges', { gap: 12, height: 110, smooth: 9 }]] },
  { id: 'treasure', name: 'treasure map', note: 'x is around here somewhere', mood: 'print', steps: [['contour', { fill: 0, levels: 13, smooth: 26 }], ['stain', { amount: 60 }], ['burn', { amount: 34, ember: 0 }]] },
  { id: 'back-page', name: 'back page news', note: 'local pet does thing', mood: 'print', steps: [['mono', { contrast: 30 }], ['newsclip', { size: 8, age: 60, ghost: 45 }], ['crumple', { amount: 35 }]] },
  /* screens */
  { id: 'car-boot-vhs', name: 'car boot VHS', note: 'taped over at least twice', mood: 'screen', folder: 'fur-stars', steps: [['develop', { warmth: 20, contrast: 25, fade: 12 }], ['vhs', { amount: 70, track: 55, stamp: 2 }], ['crt', { size: 6, curve: 25 }, 60]] },
  { id: 'arcade-floor', name: 'arcade carpet', note: '10p a go, sticky buttons', mood: 'screen', folder: 'checker-stars', steps: [['dither', { palette: 2, size: 7, punch: 35 }], ['prism', { amount: 9 }, 80], ['crt', { size: 7, glow: 80 }, 55]] },
  { id: 'terminal', name: 'green terminal', note: 'press any key', mood: 'screen', steps: [['ascii', { size: 13, colour: 1, ink: '#3dff7a', glow: 70, punch: 55 }], ['crt', { size: 6, curve: 45 }, 45]] },
  { id: 'ascii-ghost', name: 'typed on nothing', note: 'text only, see-through behind', mood: 'screen', steps: [['develop', { contrast: 20, sat: 35 }], ['ascii', { size: 10, colour: 0, behind: 0, glow: 0, punch: 60, edges: 60, flip: 1 }]] },
  { id: 'follow-code', name: 'wake up', note: 'follow the white rabbit', mood: 'screen', steps: [['develop', { contrast: 40 }], ['coderain', { size: 13, photo: 70 }]] },
  { id: 'being-watched', name: 'being watched', note: 'subject located. subject located', mood: 'screen', steps: [['mono', { contrast: 35 }, 85], ['tracker', { inside: 1, size: 120, lines: 70 }], ['grain', { amount: 30 }]] },
  { id: 'thermal', name: 'heat camera', note: 'warm bits glow', mood: 'screen', steps: [['blur', { radius: 9 }], ['gradmap', { map: g('thermal'), punch: 30 }], ['pixel', { size: 7 }, 60], ['tracker', { ink: '#d7ff3e', size: 200, lines: 0 }]] },
  { id: 'help-me', name: 'help me, you’re my only hope', note: 'beamed across the galaxy', mood: 'screen', steps: [['hologram', { flicker: 60 }], ['prism', { amount: 6 }]] },
  { id: 'reposted', name: 'reposted 400 times', note: 'who even made this', mood: 'screen', steps: [['develop', { sat: 60, contrast: 45, warmth: 25 }], ['jpeg', { crush: 82, fry: 65 }], ['sharpen', { amount: 80 }]] },
  { id: 'handheld', name: 'four shades of green', note: 'needs new batteries', mood: 'screen', steps: [['dither', { palette: 1, size: 9, punch: 40 }], ['led', { size: 9, glow: 0 }, 25, 1]] },
  /* handmade */
  { id: 'grandmas-sampler', name: "grandma's sampler", note: 'stitched by hand, sort of', mood: 'made', folder: 'monkey-corduroy', steps: [['poster', { levels: 6, smooth: 12 }], ['embroidery', { size: 12, colours: 9, lift: 70 }]] },
  { id: 'cutout-club', name: 'cut-out club', note: 'coloured paper, blunt scissors', mood: 'made', folder: 'caterpillar-green', steps: [['cutpaper', { layers: 6, smooth: 18, depth: 70, pop: 65 }]] },
  { id: 'xmas-jumper', name: 'itchy jumper', note: 'a present. you have to wear it', mood: 'made', steps: [['develop', { sat: 24, contrast: 20 }], ['knit', { size: 14, yarns: 8, fluff: 70 }]] },
  { id: 'brick-box', name: 'brick box', note: 'do not step on', mood: 'made', steps: [['develop', { sat: 28, contrast: 24 }], ['bricks', { size: 24, colours: 6 }]] },
  { id: 'chapel', name: 'chapel window', note: 'saint of whatever this is', mood: 'made', steps: [['develop', { sat: 30, contrast: 22 }], ['stained', { size: 56, glow: 75 }]] },
  { id: 'rainy-kit', name: 'rainy day kit', note: 'gave up about halfway', mood: 'made', steps: [['numbers', { done: 55, levels: 6 }], ['stain', { amount: 40, cx: 82, cy: 18 }]] },
  { id: 'gallery', name: 'proper painting', note: 'please do not touch', mood: 'made', steps: [['develop', { sat: 16, contrast: 14 }], ['oil', { size: 13, lift: 75 }], ['vignette', { amount: 30 }]] },
  { id: 'lost-pieces', name: 'charity shop jigsaw', note: 'three pieces missing', mood: 'made', steps: [['puzzle', { size: 120, lost: 9, loose: 40 }]] },
  { id: 'bunny-hop', name: 'holo rabbit', note: 'rare. do not swap', mood: 'made', folder: 'rabbits', steps: [['develop', { sat: 25, contrast: 15 }], ['foil', { bands: 8, keep: 65 }], ['glitter', { amount: 35 }, 55]] },
  /* strange */
  { id: 'swamp-thing', name: 'swamp thing', note: 'left in the pond overnight', mood: 'strange', folder: 'crocodile', steps: [['gradmap', { map: g('forest') }, 80], ['ripple', { amount: 60, size: 95 }], ['dream', { tint: '#c9ffd9', amount: 45 }]] },
  { id: 'jelly-disco', name: 'jelly disco', note: 'everything is shiny now', mood: 'strange', folder: 'caterpillars', steps: [['acid', { bands: 3, keep: 55 }, 70], ['puff', { depth: 70, gloss: 85 }]] },
  { id: 'chrome-heart', name: 'liquid metal', note: 'poured, not printed', mood: 'strange', steps: [['chrome', { smooth: 62, depth: 34, rain: 30 }], ['sparkle', { amount: 45, catch: 92, length: 80 }]] },
  { id: 'rabbit-hole', name: 'rabbit hole', note: 'it goes all the way down', mood: 'strange', steps: [['droste', { zoom: 380, inner: 24 }], ['gradmap', { map: g('violet') }, 45, 4]] },
  { id: 'time-smear', name: 'time smear', note: 'moved while reality was scanning', mood: 'strange', steps: [['sort', { cut: 34, len: 620 }], ['scan', { amount: 38 }], ['prism', { amount: 12 }]] },
  { id: 'echo-chamber', name: 'echo chamber', note: 'chamber, chamber, chamber', mood: 'strange', steps: [['echo', { count: 9, hue: 38, fade: 30 }], ['grain', { amount: 25 }]] },
  { id: 'op-dream', name: 'hypnotist', note: 'you are feeling sleepy', mood: 'strange', steps: [['develop', { contrast: 45, lows: 20 }], ['opart', { style: 0, size: 11, push: 95, smooth: 12, a: '#d6214a', b: '#ffe9e0' }]] },
  { id: 'wet-window', name: 'crying at the window', note: 'music video, 2 a.m.', mood: 'strange', steps: [['gradmap', { map: g('deep sea') }, 55], ['raindrops', { amount: 75, fog: 24 }]] },
  { id: 'emoji-soup', name: 'emoji soup', note: 'a face made of faces', mood: 'strange', steps: [['develop', { sat: 35, contrast: 25 }], ['emoji', { size: 30 }]] },
  { id: 'house-fire', name: 'saved from the fire', note: 'only this one made it', mood: 'strange', steps: [['develop', { warmth: 30, fade: 20, sat: -20 }], ['burn', { amount: 55, ember: 70 }], ['crumple', { amount: 45 }]] },
];
export const cook = (r: Recipe): Layer[] => r.stack ? r.stack.map((l) => ({ ...structuredClone(l), id: crypto.randomUUID() })) : r.steps.map(([f, p = {}, mix = 100, blend = 0, w]) => newLayer(f, p, { mix, blend, ...(w ? { where: { ...somewhere(w.on ?? 0), ...w } } : {}) }));
