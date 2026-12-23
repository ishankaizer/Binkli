# Effects engine

Every effect runs on the GPU and is one object in `src/fx/` (`print.ts`, `craft.ts`, `blur.ts`, `wild.ts`, `rest.ts`):

```ts
fx('duotone', 'Duotone', 'colour', { dark: ink('shadows', '#23106b'), ... }, `vec4 fx(vec2 uv){ ... }`)
```

- **Name and description** live in `about.ts`. An effect without an entry there still renders in old pages but isn't offered.
- **Parameters** (`num`, `ink`, `ramp`, `pick`, `words`) create the controls and the `p_<key>` uniforms. There is no second list.
- **Body** returns straight-alpha colour. Pass an array for several passes; `extra` supplies a CPU-drawn helper such as a glyph sheet.
- **Order matters.** Each layer reads the output of the one before, with its own strength and blend mode.
- **Where**: any layer can be limited to a spot, a band, one side, the subject, the background, or the bright or dark parts. The mask is applied in the mix step, so effects don't need to know about it. Subject masks come from `findSubject()` in `cut.ts` and are worked out the first time they're needed.
- **Sizes** use `U`, a thousandth of the picture's short side, so preview and export match.
- **Helpers** in `src/gl/glsl.ts`: `S` source, `O` untouched original, `L` luminance, `grad`, `soft`, `tooth` paper grain, noise.

Thumbnails run the real effect on the selected item, with `FxRunner.coarse` enlarging the detail so it still reads.

Recipes (`src/state/recipes.ts`) are named stacks grouped by mood; some are shown as the folders in `public/folders`. Recipes people save keep whole layers and live in IndexedDB.
