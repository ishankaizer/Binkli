/** One effect = one object. Params drive the UI and become `p_<key>` uniforms; there is no second list to keep in sync. */
export type Num = { t: 'num'; label: string; min: number; max: number; def: number; step?: number; /** Slider curve: 2 gives the low end twice the room. */ pow?: number };
export type Ink = { t: 'ink'; label: string; def: string };
export type Pick = { t: 'pick'; label: string; options: string[]; def: number };
export type Words = { t: 'words'; label: string; def: string };
/** A gradient, written `#rrggbb@position,…` with positions 0..100. Reaches the shader as a 256×1 texture. */
export type Ramp = { t: 'ramp'; label: string; def: string };
export type ParamDef = Num | Ink | Pick | Words | Ramp;
export type ParamValue = number | string;
export type Params = Record<string, ParamValue>;

export interface Pass {
  /** Body defining `vec4 fx(vec2 uv)` returning straight-alpha colour. */
  body: string;
  repeat?: (p: Params) => number;
  /** Render this pass at a fraction of the layer size. */
  scale?: number;
}

export interface Effect {
  id: string;
  name: string;
  group: GroupId;
  /** Extra search terms. */
  tags?: string;
  /** Other groups it is listed under. */
  also?: GroupId[];
  /** One plain sentence: what it does. */
  what?: string;
  /** Still runs in old notebooks, no longer offered. */
  hidden?: boolean;
  params: Record<string, ParamDef>;
  passes: Pass[];
  /** Optional CPU-drawn helper texture (glyph sheets, word patterns). */
  extra?: { key: (p: Params) => string; draw: (p: Params, w: number, h: number) => HTMLCanvasElement };
}

export type GroupId = 'basics' | 'blur' | 'colour' | 'print' | 'craft' | 'text' | 'glitch' | 'bend' | 'light' | 'wear' | 'develop';

export const num = (label: string, min: number, max: number, def: number, step = 1, pow?: number): Num => ({ t: 'num', label, min, max, def, step, pow });
export const ink = (label: string, def: string): Ink => ({ t: 'ink', label, def });
export const pick = (label: string, options: string[], def = 0): Pick => ({ t: 'pick', label, options, def });
export const ramp = (label: string, def: string): Ramp => ({ t: 'ramp', label, def });
export const words = (label: string, def: string): Words => ({ t: 'words', label, def });
export const fx = (id: string, name: string, group: GroupId, params: Record<string, ParamDef>, body: string | Pass[], more: Partial<Effect> = {}): Effect =>
  ({ id, name, group, params, passes: typeof body === 'string' ? [{ body }] : body, ...more });

export const INK = '#1b1a22', PAPER = '#f4efe2', BLUE = '#2f49d1', RED = '#ff4a30', SUN = '#ffc21f', PINK = '#ff7db8', GREEN = '#1f8f5f';
