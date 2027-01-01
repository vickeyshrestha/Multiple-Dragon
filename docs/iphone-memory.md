# iPhone crashes: what was wrong, and the rules that keep it away

iPhone browsers run the game in two processes, the page and the graphics process. iOS closes either one when it holds too
much, without a word: the game "restarts", or its graphics reset. Measured with Apple's WebKit on a Mac (page + graphics):

| | before | after |
|---|---|---|
| stages 1, 2, 3 in a row, highest | 1171 + 583 MB | 790 + 149 MB |
| all five stages in a row, highest | 1402 + 617 MB | 911 + 497 MB |
| stage 1, jets, stage 2, run & gun, highest | 1120 + 579 MB | 745 + 209 MB |
| Chitwan, graphics process while walking | up to 596 MB | 153 to 290 MB |

Ordinary play inside one stage is about as large as before (stages 4 and 5 hold somewhat more in the page): what went
are the peaks. Nobody has measured the limit of a real iPhone.

## What took the memory
1. **Every sprite was unpacked at every loading screen** (480 MB), and WebKit keeps an `<img>` drawn on a canvas twice, the
   second time for good. Now `picturePool.ts` draws `ImageBitmap`s of the stage's fighters only, and closes them.
2. **Animals in Chitwan**: `drawImage(webglCanvas)` copies the whole canvas, and the shared canvas only ever grew (5.6 MB,
   three times a frame). `glBuffer.ts` shrinks it again and skips animals that are off screen.
3. **The next section was prepared at the start of a stage.** `fetchAhead.ts` now only downloads it; it has its own
   loading screen. The same goes for the next stage's textures.
4. **Spinning, bouncing letters**: WebKit keeps every shape of a glyph it has drawn (80 MB for the opening shout).
   `hypeText.ts` paints each letter once and moves the picture.
5. **17 music tracks buffered** (75 MB): `audio.ts` unlocks them with silence and loads a song when it is played.
6. **Painted caches** piled up from stage to stage: `dropPaintedCaches()` in `engine.ts`.

Nearly all of it is for iPhone / iPad only (`LEAN_PICTURES` in `picturePool.ts`); other devices work almost exactly as
before. A PC or Android phone has the same habits, only more room, so the rules below are good for every device.

## Where things are
| File | What it does |
|---|---|
| `src/picturePool.ts` | `LEAN_PICTURES`; keeps the bitmaps of this stage's sprites, closes those not drawn for 20 s above 120 MB |
| `src/sprites.ts` | `get()`, `getClean()`, `isPicture()`, `STAGE_GROUPS`, `prepareStage()`, `releaseAll()` |
| `src/fetchAhead.ts` | `SECTION_FILES`, `fetchAhead()`, `readySection()`: download now, unpack later |
| `src/texturePreload.ts` | the stage textures: this stage's are unpacked, the next stage's only downloaded |
| `src/glBuffer.ts` | `BufferFit` (a shared 3D canvas that also shrinks), `outOfSight()` |
| `src/canvasReset.ts` | `onCanvasCacheReset()`: every cached canvas must be able to go and be painted again |
| `src/sectionMemory.ts` | a finished jet or run & gun section lets its art go |
| `src/memoryGuard.ts` | counts 3D memory and shadows, lowers the 3D resolution in need, writes the crash note |

`memoryGuard.ts` does **not** count pictures, canvases or sound: its number looked healthy all through the crashes.

## Rules for new work
The short list is in [CLAUDE.md](../CLAUDE.md). How to follow it:

- **A sprite.** `const img = this.sprites.get('punk/punk_01.png')` each frame, then draw it. On an iPhone it is a bitmap
  that answers like an `<img>` (`naturalWidth`, `complete`, `src`). One that is not ready yet is drawn from its `<img>`
  meanwhile, so nothing is missing, but it costs memory twice: list its folder in `STAGE_GROUPS`. Files directly in
  `sprites/`, and in `props`, `special` and `chitwan`, are loaded one by one instead of as a folder.
- **A section with its own art.** Add its files to `SECTION_FILES` (a test checks that they exist), prepare them in the
  section's constructor behind its `ShmupLoader`, and release them in `sectionMemory.ts`.
- **A cached canvas.** `onCanvasCacheReset(() => cache.clear())` next to the cache. A size or colour that changes all the
  time must be rounded before it goes into the key, or every frame adds a canvas.
- **A 3D picture on the 2D canvas.** `drawImage(webglCanvas)` copies the *whole* WebGL canvas, not the part you ask for. Keep
  the canvas as small as the picture, and draw it once per frame.
- **A model.** Use the `_lite` file on phones like the others do (`useFullModels()`), with textures of 1024 or less.

## Things that were tried and do not help
- Dropping an `<img>` or revoking its blob URL: the graphics process keeps its copy.
- Handing 3D pictures over with `transferToImageBitmap()`: the memory only moves to the other process.
- `gl.finish()`, `preserveDrawingBuffer` or reading a pixel back every frame: no change.

## Checking a change
Chrome, its phone view and the tests do not show this kind of crash. The numbers above come from Apple's WebKit in a small
Mac window that pretends to be an iPhone, adding up the page process and the graphics process (`footprint -p <pid>`).
What matters is the highest point, and it is at loading screens and where one stage follows another: go through several
stages in a row, then play on a real iPhone.

## After a crash
Open the game with `?diag=1` on the same phone and start a stage: "last crash" says in which stage it was, how long it had
been played, and how much 3D memory was held. After a crash the game also turns the graphics down one step.
