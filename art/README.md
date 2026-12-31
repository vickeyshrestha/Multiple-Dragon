# art/ — source art kept for the future

Everything the game ships lives in `public/`. This folder keeps the **sources** those files were made from, so they can be
re-cut, re-baked or re-generated later without the original downloads. Nothing here is loaded by the game.

## Heroes and Boss Vickey (`saroj_hd/`, `kiran_hd/`, `manoj_hd/`, `abhas_hd/`, `vickey_hd/`)

| file | what it is |
|---|---|
| `<name>_00_master.png` | the master turnaround: the identity/outfit reference every sheet was generated from (original PNG) |
| `ref_face.jpg`, `ref_outfit.png` / `ref_kit.png` | the face and outfit references given to the image model |
| `PROMPTS.md` | the exact prompts for every sheet |
| `sheets/<name>_NN.webp` | the generated animation sheets the shipped frames were cut from (quality-95 WebP: ~0.35 MB instead of ~1.7 MB, visually identical; the originals were already JPEG-compressed by Gemini) |

The sheets matter because image models never give the same picture twice: to re-cut frames (another size, a fixed crop,
a new anchor) you need these exact sheets. The cutting scripts are in `scratch/` (`make_vickey_hd.py`; the hero sheets were cut
with the same abhassheet pipeline) and the frames land in `public/sprites/<name>_hd/`.

Extras: `abhas_hd/sheets/abhas_taunt.webp` (taunt sheet), `manoj_hd/special_munna/` (Manoj's uppercut special frames + the
"shoryureppa" sound), `vickey_hd/audio_src/` (original whistle and laugh recordings; the game plays trimmed copies).

## Other characters and places

- `goons_hd/` — the HD goon sheets (Black Leather, Heavyweight Hoodie, Kala, Kalyani, Mohawk Madan, Olive Jacket, Rekha).
- `pokhara_npcs/` — the Pokhara townsfolk sheets.
- `buildings/`, `chitwan_houses/`, `himalaya_houses/` — house fronts/sides (see each README).
- `pokhara_elevator/` — the tall street-to-rooftop picture: prompt, canvas, and the raw Nano Banana result.
- `stage3_elev/` — how the elevator door, rooftop floor, fence and lamp were baked from 3D models (README). Only the small
  lamp model is kept (`src/lights.glb`); the door, floor and fence models were 46–200 MB each and are not kept.

## Sounds and models

- `sfx_src/` — original hit / KO sound recordings (the game plays trimmed copies from `public/audio/sfx/`).
- `models_src/` — 3D models not (yet) in the game: the two lion statues and the news helicopter (from its zip; the zip's
  Convert3D.exe was left out).
