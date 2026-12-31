# Pseudo-3D houses: how the Chitwan houses were fixed

Notes for whoever works on the houses next (a person or a Claude session). They cover the 18 village houses and the
Safari Lodge of stage 4. The same method works for any new house made from a front picture and a side-wall picture.

## Where things are

| What | File |
| --- | --- |
| Original green-screen pictures and their prompts | `art/chitwan_houses/` (`PROMPTS.md`) |
| Cutting script, with all hand-measured points | `scratch/make_chitwan_houses.mjs` |
| Cut pictures used by the game | `public/textures/chitwan_houses_1.webp`, `chitwan_houses_2.webp`, `chitwan_hotel.webp` |
| Measurements for the game (generated, do not edit) | `src/chitwanHousesData.ts` |
| Drawing code | `src/chitwanHouses.ts` |
| Where the houses stand (`CHITWAN_VILLAGE`: all 18 with equal gaps on the flat street, none on the slope or by the river) | `src/stage4Assets.ts` |
| Tests | `tests/chitwanHouses.test.ts` |

## What was wrong

The pictures were fine. The way front and side were joined was not:

1. **Verandas:** the side was attached at the solid back wall, not at the front post, so sky showed at the corner.
2. **Roofs:** the side roof was squeezed on its own and did not follow the sloping edge of the front roof.
3. **Heights:** the generator draws front and side at slightly different heights, so eaves, floors and plinths did not
   meet.
4. **Gable roofs** are painted narrower at the ridge than at the eaves, so the side's peak stuck out as a spike.

## The fix

**One projection for everything.** `projectChitwan(x, h, z)` turns a place on the house (sideways, height, depth) into a
place on screen. Depth 0 is the front post, 1 the far end of the side wall. Parts that share a point on the house share it
on screen, wherever the house stands.

**Each part has its own plane.** Porch posts, house wall, plinth, concrete slabs and roof edge stand at different distances
from the middle of the house (`post`, `wall`, `plinth`, `slabs`, `tip`). Do not draw the side as one flat picture.

**Roofs**
- *Hip* (thatch sloping on all sides): the side roof leans in from the eaves' corner to the end of the front's ridge.
- *Gable* (triangular end wall): the script first stretches the front roof until its ridge is as long as its eaves. The
  roof edge then stands upright, in front of the wall, with a dark underside between them.
- *Flat* (concrete): no roof, but every slab gets its own plane.

**Heights are matched by the script.** `rows: [[side row, front row], ...]` lists ridge, eaves, floors, plinth and ground.
The side picture is stretched between those rows until they are level with the front.

**Small gaps are filled on purpose:** wall colour behind bent corners, the wall behind a porch, the top of the plinth, the
underside of roofs and slabs.

**The slant fades in** (`TILT_IN`), because a house near the middle of the screen would otherwise show its far roof edge
hanging down like a flap.

Settings at the top of `src/chitwanHouses.ts`: `DEPTH` (how much of the side shows), `EYE` (eye height above the ground),
`TILT_IN`, `SLICE` (strip width).

## Adding or changing a house

1. Make a front and a side picture with the prompts in `PROMPTS.md`.
2. Lay a ruler grid over both and read off the points. The comment above `SETS` in the script explains each one. Being
   about 5 sheet px off is already visible.
3. Things painted in both pictures (water tank, laundry, dish) show up twice: remove them from the side with `erase`.
4. `sharp` is not a dependency of this project. Install it in a folder outside the repo, copy the script there and run it
   from the repo's root:
   `node <that folder>/make_chitwan_houses.mjs art/chitwan_houses public/textures src/chitwanHousesData.ts`
5. Raise the `?v=` number in **both** `src/chitwanHouses.ts` and `STAGE_TEXTURES` in `src/texturePreload.ts`. Browsers keep
   the old pictures for up to a day, and if the two addresses differ the houses do not appear at all (a test checks this).
6. Look at each house far left, left of the middle, in the middle and far right, then in the game itself.

## Known leftovers

- A house can have another side picture for its left end (`left` in the script). Set 2, house 1 (hay barn,
  `hay_barn_left_side.jpeg`) and house 3 do that.
- The side of the two-storey house with the ladder (set 2, house 7) is `ladder_house_side.jpeg`. That picture is an edited
  front, so only the part to the right of its doors is used.
- Not yet tried on a real phone.

## Related

The Kathmandu and Pokhara shops (`src/newariHouses.ts`), the Ciya Cafe (`src/ciyaTower.ts`) and the palace
(`src/palace.ts`) each have their own drawing code; their originals are in `art/buildings/`.
