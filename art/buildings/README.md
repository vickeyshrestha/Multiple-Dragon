# Buildings: the original green-screen pictures

Made with Nano Banana. The game does not load these files; it loads the sheets cut from them in `public/textures/`.
To cut a sheet again, run its script from a folder where `sharp` is installed (it is not a dependency of the game),
with full paths to the pictures:

| Pictures | Command | Sheet | Drawn by |
|---|---|---|---|
| `kathmandu_fronts`, `kathmandu_walls` | `node make_newari_houses.mjs kathmandu <fronts> <walls> <out>` | `newari_houses.webp` | `src/newariHouses.ts` |
| `pokhara_fronts`, `pokhara_walls` | `node make_newari_houses.mjs pokhara <fronts> <walls> <out>` | `lakeside_houses.webp` | `src/newariHouses.ts` |
| `ciya_cafe_front`, `ciya_cafe_side` | `node make_ciya_tower.mjs <front> <side> <out>` | `ciya_tower.webp` | `src/ciyaTower.ts` |
| `palace_building`, `palace_towers`, `palace_forecourt` | `node make_palace.mjs <building> <towers> <forecourt> <out>` | `narayanhiti.webp` | `src/palace.ts` |

The scripts are in `scratch/`.
