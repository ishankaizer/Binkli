# Architecture

## One lit surface

Everything you see on the desk is drawn by a single WebGL2 canvas (`src/gl/board.ts`): background, notebook, items, binding, and the paper of the tools panel. The DOM on top holds only text, controls and the tray props.

That is why the panel has no seam. It is one sheet of paper whose left edge is torn (`PANEL` in `scene.glsl.ts`), not a texture strip next to a box.

A frame goes: desk + page → items in order (shadow, then sheet) → binding → page turn, if one is running → panel paper → final blit. Frames are only drawn when something moves.

**Light.** One window light plus a lamp that follows the cursor. `uDark` fades between daylight and torch mode; in the dark, edges nearest the lamp get a rim glow. While the pointer is over the panel in torch mode, the lamp rests on the selected item.

**Coordinates.** The page is 1600 × 1120 units. `cam` maps units to pixels. Texture `v = 0` is the top everywhere; only the final blit flips.

**Items** are 14 × 14 meshes, so they lift, trail and bend while held. Position, rotation, scale and lift are springs.

## From photo to thing on the page

`content()` → effect stack → `makeSkin()`

1. content: photo (cropped, masked), letters, strokes, tape or paper
2. effects: `FxRunner.stack`, see [effects-engine.md](./effects-engine.md)
3. skin: border, tear, perforation, plus a form map (distance to edge, normal, gloss) used for lighting, shadow and hit-testing

Skins are cached per item and rebuilt when their inputs or the size bucket change. If frames stay slow, `onSlow` lowers the resolution a step.

## State

`src/state/store.ts` (zustand). `edit(fn, tag)` is the only way to change the document. Calls sharing a tag merge into one undo step; tags starting `g:` are one pointer gesture. The document and user images autosave to IndexedDB; images are stored once and referred to as `asset:<id>`.

"Fresh page" turns to a new page and keeps the old one.

## Cut-outs

`src/state/cut.ts` runs MediaPipe's interactive segmenter in the browser. The model (6 MB) and its WebAssembly load on first use and are served from this site; photos are never uploaded. `@mediapipe/tasks-vision` is pinned to 0.10.x because 1.x needs a different 30 MB model.

## Debugging

In dev, `window.__board` and `window.__s` expose the renderer and store, and `#hq` in the URL disables automatic resolution scaling.
