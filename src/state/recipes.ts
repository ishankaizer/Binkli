import { newLayer, type Layer } from '../fx';
type R = [fx: string, params?: Record<string, number | string>, mix?: number, blend?: number];
export interface Recipe { id: string; name: string; note: string; folder: string; steps: R[] }
/** One tuned stack per real folder in public/folders. */
export const RECIPES: Recipe[] = [
  { id: 'corner-shop', name: 'corner shop comic', note: 'fat dots, loud ink, bad registration', folder: 'strawberry', steps: [['popart', { size: 13, pop: 75 }], ['prism', { amount: 7 }, 70], ['newsclip', { age: 25, ghost: 10 }, 35, 1]] },
  { id: 'gig-poster', name: 'gig poster', note: 'two inks, one night only', folder: 'star-horse', steps: [['develop', { contrast: 45, exposure: 5 }], ['riso', { ink1: '#ff3d8b', ink2: '#1c2fb8', size: 8, slip: 12 }], ['fold', { cols: 1, rows: 2, wear: 60 }]] },
  { id: 'car-boot-vhs', name: 'car boot VHS', note: 'taped over at least twice', folder: 'fur-stars', steps: [['develop', { warmth: 20, contrast: 25, fade: 12 }], ['vhs', { amount: 70, track: 55, stamp: 2 }], ['crt', { size: 6, curve: 25 }, 60]] },
  { id: 'photocopier-hell', name: 'photocopier hell', note: 'a copy of a copy of a copy', folder: 'fragile', steps: [['photocopy', { generations: 80, streaks: 65, dark: 56 }], ['slice', { slices: 9, amount: 14, split: 0 }], ['crumple', { amount: 45 }]] },
  { id: 'grandmas-sampler', name: "grandma's sampler", note: 'stitched by hand, sort of', folder: 'monkey-corduroy', steps: [['poster', { levels: 6, smooth: 12 }], ['embroidery', { size: 12, colours: 9, lift: 70 }]] },
  { id: 'cutout-club', name: 'cut-out club', note: 'coloured paper, blunt scissors', folder: 'caterpillar-green', steps: [['cutpaper', { layers: 6, smooth: 18, depth: 70, pop: 65 }]] },
  { id: 'swamp-thing', name: 'swamp thing', note: 'left in the pond overnight', folder: 'crocodile', steps: [['ramp', { ramp: 4 }, 80], ['ripple', { amount: 60, size: 95 }], ['dream', { tint: '#c9ffd9', amount: 45 }]] },
  { id: 'sausage-dog-days', name: 'sausage dog days', note: 'found in a shoebox, 1974', folder: 'dachshund', steps: [['develop', { warmth: 45, fade: 30, sat: -8, contrast: 10 }], ['leak', { amount: 60 }], ['dust', { dust: 60, scratch: 55 }], ['grain', { amount: 42 }]] },
  { id: 'jelly-disco', name: 'jelly disco', note: 'everything is shiny now', folder: 'caterpillars', steps: [['acid', { bands: 3, keep: 55 }, 70], ['puff', { depth: 70, gloss: 85 }]] },
  { id: 'bunny-hop', name: 'holo rabbit', note: 'rare. do not swap', folder: 'rabbits', steps: [['develop', { sat: 25, contrast: 15 }], ['foil', { bands: 8, keep: 65 }], ['glitter', { amount: 35 }, 55]] },
  { id: 'arcade-floor', name: 'arcade carpet', note: '10p a go, sticky buttons', folder: 'checker-stars', steps: [['dither', { palette: 2, size: 7, punch: 35 }], ['prism', { amount: 9 }, 80], ['crt', { size: 7, glow: 80 }, 55]] },
];
export const cook = (r: Recipe): Layer[] => r.steps.map(([f, p = {}, mix = 100, blend = 0]) => newLayer(f, p, { mix, blend }));
