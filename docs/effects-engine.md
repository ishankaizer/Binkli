# Effects engine

Every effect runs on the GPU and is one object in `src/fx/` (`print.ts`, `craft.ts`, `rest.ts`):

```ts
fx('duotone', 'Duotone', 'colour', { dark: ink('shadows', '#23106b'), ... }, `vec4 fx(vec2 uv){ ... }`)
```

- **Parameters** (`num`, `ink`, `pick`, `words`) create the controls and the `p_<key>` uniforms. There is no second list.
- **Body** returns straight-alpha colour. Pass an array for several passes; `extra` supplies a CPU-drawn helper such as a glyph sheet.
- **Order matters.** Each layer reads the output of the one before, with its own strength and blend mode.
- **Sizes** use `U`, a thousandth of the picture's short side, so preview and export match.
- **Helpers** in `src/gl/glsl.ts`: `S` source, `O` untouched original, `L` luminance, `grad`, `soft`, `tooth` paper grain, noise.

Thumbnails run the real effect on the selected item, with `FxRunner.coarse` enlarging the detail so it still reads.

Recipes (`src/state/recipes.ts`) are named stacks, one per folder in `public/folders`.
