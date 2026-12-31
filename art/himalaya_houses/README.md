# The Himalaya / Mustang village of stage 5

Twelve painted houses, built into the stage's 3D world. Notes for whoever works on them next (a person or a Claude session).

## Rules of this stage

- The first half (the pass) is empty snow. The village begins only **behind** the first Quesadilla fight.
- The ice cave is a different place: no houses, nothing there may change.
- The doors fit the heroes: a hero at the back of the street is 149 px tall, a door opening is about 150 to 165 px.
- Villagers and yaks are sized to the same hero: grown-ups 134 to 148 px, children 94 to 106, a grown yak 150 (`src/stage5_3d.ts`).

## Where things are

| What | File |
| --- | --- |
| Original green-screen pictures: `set<N>_fronts.jpeg`, `set<N>_sides.jpeg` (2 x 2 houses each) | `art/himalaya_houses/` |
| Cutting script, with all hand-measured points | `scratch/make_himalaya_houses.mjs` |
| Cut pictures used by the game | `public/textures/himalaya_houses_1.webp`, `himalaya_houses_2.webp` |
| Measurements for the game (generated, do not edit) | `src/himalayaHousesData.ts` |
| 3D pieces, order and places of the houses, places of villagers and yaks | `src/himalayaHouses.ts` |
| The stage's 3D world that holds them | `src/stage5_3d.ts` |
| Tests | `tests/himalayaHouses.test.ts` |

## How it differs from Chitwan

Chitwan's houses are drawn on a flat canvas that imitates perspective. Stage 5 already has a real perspective camera, so
here every piece is a real surface in the scene: front, sloping roof, side walls, roof edges, step, undersides of the eaves.
Villagers, yaks and falling snow then stand in front of the houses by themselves.

- **No sliding:** things at that depth would scroll slower than the street. `update()` moves every house (and villager and
  yak) each frame so it stays level with its place on the street.
- **Door height:** in the script, rows below `split` are stretched (`low`) and rows above squeezed (`up`). Change these two
  numbers to resize a door without changing the width of the house.
- **Gables:** the front roof is straightened first (ridge as long as the eaves), then leans back to the ridge.
- **Flat roofs:** the painted snow is round at both ends; a piece across the corner fills the notch between them.
- **Colours** are shown as painted, without the scene's light or fog.
- **The Crystalwing dragon** flies behind the houses: `boxes()` gives it their outlines.

## Adding or changing a house

1. Add it to `HOUSES` in the script (measure in sheet px) and its `id` to `VILLAGE_ORDER` in `src/himalayaHouses.ts`.
2. Run the script (its first lines say how; it needs `sharp`).
3. When pictures that are already live change, add or raise `?v=` in **both** `HIMALAYA_ATLASES` and `STAGE_TEXTURES`
   (`src/texturePreload.ts`), or players keep the old picture with the new measurements.
4. Look at it at the left edge, the middle and the right edge of the screen.

## The finale: open snow, the crowd and the dragon

- All twelve houses stand before the second Quesadilla fight. `VILLAGE_END` (13180) is the right edge of the last one; the
  fight locks the camera at 13400, so no house is in the picture. The stage is 14760 long (`STAGE5_WORLD_MAX`).
- `src/finaleCrowd.ts`: the Kathmandu crowd's people (`ktmCrowd.bakeRow`, `tall`) in three rows far behind the village. The
  rows begin behind the middle of the last house (so their start is never seen) and run past the right edge of the arena.
  They are painted before the houses without a depth test, so the foothills never cover them.
- `FinaleChants` (same file): the comic balloons and their words (`CHANTS`).
- Noise: `public/audio/finale_crowd.m4a`, played by `crowdAmbience()` in `src/audio.ts` for as long as the crowd is on the
  screen. Every round starts elsewhere in the recording and overlaps the one before by 4 s, so no loop is heard.
- The background dragon comes only when the camera is past the village (`OPEN_SNOW_X`).
- New houses at the end of the row push the last house to the right: move the fight and the world's end with it
  (`tests/himalayaHouses.test.ts` checks this).
