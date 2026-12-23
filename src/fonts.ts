import '@fontsource-variable/shantell-sans/full.css';
import '@fontsource/bagel-fat-one/latin.css';
import '@fontsource/climate-crisis/latin.css';
import '@fontsource/dynapuff/latin-700.css';
import '@fontsource/abril-fatface/latin.css';
import '@fontsource/anton/latin.css';
import '@fontsource/unifrakturcook/latin.css';
import '@fontsource/special-elite/latin.css';
import '@fontsource/pacifico/latin.css';
import '@fontsource/rock-salt/latin.css';
import '@fontsource/vt323/latin.css';
import '@fontsource/monoton/latin.css';
import '@fontsource/chango/latin.css';
import '@fontsource/limelight/latin.css';
import '@fontsource/caveat-brush/latin.css';
import { FONTS } from './gl/type';

let ready: Promise<unknown> | null = null;
/** Canvas text silently falls back unless the face is loaded first. */
export const fontsReady = () => (ready ??= Promise.all(FONTS.map((f) => document.fonts.load(`${f.weight ?? 400} 40px ${f.css}`, 'Aa!').catch(() => null))));
