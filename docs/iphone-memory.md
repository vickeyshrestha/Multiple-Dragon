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

All of it is for iPhone / iPad only (`LEAN_PICTURES`); other devices work as before.

## Rules for new art
- Get sprites with `sprites.get()` **each frame**. Never keep the result: it may be closed later.
- Do not test a sprite with `instanceof HTMLImageElement`; use `isPicture()`.
- Cut a sheet into frames: let the sheet go afterwards. Paint into a cached canvas: register it with `onCanvasCacheReset`.
- Big text that turns or scales: paint it once, move the picture.

## After a crash
Open the game with `?diag=1`: "last crash" says in which stage it was, for how long, and what was held.
