# Stage 3 elevator door + rooftop props (baked from 3D models)

The source models (in `C:\Users\logon\Downloads\Elevator\`) are far too heavy for a phone browser (the floor and fence
are ~1 million triangles and 170-200 MB each), and the game only ever sees them head-on. So they are rendered once,
offline, into small pictures in `public/sprites/stage3_elev/` (about 0.5 MB in all):

| picture | from | what |
|---|---|---|
| `door_frame.webp` | elevator door.glb, front | the door with its two leaves cut out (the side box is left off) |
| `door_leaf_l/r.webp` | same | the leaves, same size and place as in the frame picture |
| `door_mask.png` | depth pass | the opening: the leaves slide apart behind the frame and are trimmed to it |
| `roof_fence.webp` | rooftop fence.glb, front | one iron fence panel; it tiles |
| `roof_lamp.webp` | lights.glb, front | the lamp post; its glass globe sits 15.5 % down from the top |
| `roof_floor.jpg` | rooftop floor.glb, top-down | the middle of the flagstone slab, made seamless (half-offset cross-fade) |

## Remaking them

1. Shrink the embedded textures so a browser can load the models:
   `python scratch/glb_limit_textures.py "<model>.glb" scratch/bake3d/in/<name>.glb 4096` (names: door, fence, floor,
   lights; `scratch/bake3d/in/` is not committed).
2. With the dev server running, open `/scratch/bake3d/bake.html?file=door&view=front&px=1024` (also `depth=1` for the
   door's depth pass, `view=top` for the floor). The PNG lands in `window.__out`.
3. `scratch/bake3d/door_cut.py` cuts the door into frame, leaves and mask; `scratch/bake3d/roof_assets.py` crops the lamp,
   fence and floor. Both read the baked PNGs from `bake_out/` in the current folder and take the output folder as argument.

In game: `renderStage3Elevator` (door slides down into the back window over `ELEV_DOOR_ARRIVE` s as the lift slows, then
opens) and `drawRooftopDeck` (floor in perspective, night tint, lamp pools, fence, lamps) in `src/stage3Assets.ts`.
