# Injured Dragons: read this before changing code or art

This file is loaded into every Claude Code session in this repository. Human developers: please read it too.

## Memory: the game must not crash on iPhones (or any other device)

Until v1.2.90 the game kept restarting at random on iPhones. iOS closes a page that holds too much memory, without an
error message, so nothing warns you: a change can work perfectly on a PC and still crash a phone. The full story, the
measurements and the reasons are in [docs/iphone-memory.md](docs/iphone-memory.md). **Read it before you touch sprites,
pictures, 3D models, canvases, big text, music, loading screens, or add a stage, enemy, boss or section.**

Rules (each one broke the game once):

1. **Sprites:** call `sprites.get()` every frame and never keep the result; it may be closed later. Test for a picture with
   `isPicture()`, never `instanceof HTMLImageElement`. Never draw or unpack all sprites at once, not even to "warm them up".
2. **New fighter or boss folder:** put it in its own folder under `public/sprites/` and list that folder in `STAGE_GROUPS`
   (`src/sprites.ts`) for the stages that use it.
3. **Prepare only what is on screen now.** What comes next (section, stage, boss) is only downloaded ahead:
   `readySection()` / `fetchAhead()` in `src/fetchAhead.ts`. It is unpacked behind its own loading screen.
4. **Sheets:** once a sheet is cut into frames, let the sheet go. Only cut the heroes who are playing.
5. **Cached canvases:** register every cache with `onCanvasCacheReset()` (or clear it in `dropPaintedCaches()` in
   `src/engine.ts`), give it a size limit, and never use a key that changes every frame.
6. **3D models:** several pictures sharing one WebGL canvas use `BufferFit` (`src/glBuffer.ts`), never a canvas that only
   grows. Skip what is off screen (`outOfSight()`). Drop the renderer on reset and when idle, as the other `*3d.ts` files do.
7. **Text that turns, scales or bounces:** paint it once, then move the picture (`letterPicture()` in `src/hypeText.ts`).
8. **Music:** add a track to `MUSIC` in `src/audio.ts` and let `track()` load it. Do not preload songs.
9. **Do not remove a `LEAN_PICTURES` branch** because it looks redundant on a PC. It is the iPhone / iPad path.
10. **Picture size counts unpacked:** width x height x 4 bytes, whatever the file size. 2048 x 2048 is 16 MB.

Before you finish such a change: run `npx tsc --noEmit -p .` and `npm test`, and tell the developer which of these rules
the change touches and how it keeps them. If a rule has to be broken, say so and ask first.

If someone reports a crash: have them open the game with `?diag=1` on that phone, start a stage and read "last crash".
