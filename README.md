# Binkli

A scrapbook you can mess up. Drop photos on a notebook page, then pile on stickers, tape, torn paper, lettering and strange effects. **Make it weird.**

Live: https://binkli.vercel.app/

## Run it

```
npm install
npm run dev      # local
npm run build    # type-check + production build into dist/
npm run lint
```

Vite, React 19, TypeScript, zustand, framer-motion, three (opening scene only), MediaPipe (cut-outs only). No CSS framework.

## Deploying

Vercel builds the branch `claude/image-effects-editor-app-Ixmsa` (framework: Vite, output: `dist`). Pushing that branch updates the live site.

## Where things are

| | |
|---|---|
| `src/gl/` | the renderer: `board.ts` (desk, page, items, panel paper, page turn), `scene.glsl.ts` (its shaders), `finish.ts` (borders and coatings), `materials.ts` (what letters are made of), `stock.ts` (papers and tapes) |
| `src/fx/` | the 112 effects. One object each; the controls are generated from it. `about.ts` holds their names, descriptions and search words |
| `src/state/` | document, undo, autosave, cut-outs, recipes, starter pages, the batch line, export |
| `src/ui/` | desk interaction, tool panel, tray, batch panel, the five opening rooms |
| `public/art/` | cleaned stickers, rendered props, paper maps, crayon marks, and `pictures/`: public-domain artworks and NASA photos to play with |
| `public/folders`, `public/stickers`, `public/textures` | the original scans and photos. Don't redraw these |
| `scripts/` | how everything in `public/art` was made |

More in [`docs/architecture.md`](./docs/architecture.md), [`docs/effects-engine.md`](./docs/effects-engine.md), [`docs/known-gaps.md`](./docs/known-gaps.md) and [`docs/changelog.md`](./docs/changelog.md).

## House rules

- Nothing looks like flat vector art. If it is paper, vinyl, wax or metal, it is lit like it.
- Use the real scans. Folders, stickers and scenes are pictures, not recreations.
- No icons and no interface boxes. Tools are objects, buttons are embossed label tape, choices are circled in crayon.
- The notebook page stays put. You can lean in, but you can't lose it.
