# Boss Vickey HD sprite prompts (Nano Banana)

13 images in total: 1 master reference + 12 animation sheets of 12 frames each = **144 new frames**
(today stage 1-1 Vickey has 9 small, blurry frames from long ago: idle, two punches, a slam, a hurt, a fall and a lying pose).
He keeps his look: the maroon kurta with the gold diamond pattern, jeans, boots and glasses.

## How to run them

1. Open **one** Nano Banana chat and keep using it for all 13 prompts.
2. **Prompt 0:** attach `ref_face.jpg` (his face) and `ref_outfit.png` (his old in-game outfit), then paste Prompt 0.
   Save the result as `vickey_00_master.png`. Regenerate until the face, glasses and kurta pattern are right, because
   every later sheet copies it.
3. **Prompts 1-12:** attach `vickey_00_master.png` + `ref_face.jpg` to **every** prompt, then paste it.
   Save each result as `vickey_01.png` ... `vickey_12.png` (the sheet numbers below).
4. Choose the **largest size / 4K** and **4:3 landscape** if the app asks (the walk, sheet 02, is a wide 6x2 grid).
5. Regenerate a sheet if:
   - a frame touches or overlaps another frame;
   - feet or head are cut off;
   - the background isn't flat green, or there is a floor shadow;
   - he has a white outline or glow;
   - his face, glasses, hair or kurta pattern changes between frames;
   - a leg or arm looks doubled, blurred or broken;
   - he turns to face the camera (the get-up especially).
6. **Check the walk (sheet 02) before sending it:** frame 1 has his near (left) leg IN FRONT, frame 7 has it BEHIND.
7. Put the finished files in `C:\Users\logon\Downloads\Boss Vickey\` and tell me.

## How the game will use them

| Sheet | Move | Frames |
|---|---|---|
| 01 | guard loop + block | idle 1-8 loop; block 9-12 |
| 02 | walk | walk loop |
| 03 | jab + cross | punch = 1-6 (IMPACT 4) or 7-12 (IMPACT 10) |
| 04 | double-fist hammer | ground slam and the combo breaker (IMPACT 7) |
| 05 | shoulder charge | wind-up 1-4, charge loop 5-10, stop 11-12 |
| 06 | front push kick | kick (IMPACT 5) |
| 07 | whistle | calling his minions (whistle 4-6, the wave 8-10) |
| 08 | hurt | face 1-3, body 4-6, heavy 7-12 |
| 09 | knockdown | falling 1-9, lying 10-11 loop, KO 12 |
| 10 | get up | recovery 1-12 |
| 11 | taunt | idle trick after 2 s standing still |
| 12 | laugh / victory | when a hero falls: 1-10 once, then 11-12 loop |

---

## Prompt 0: master reference (attach ref_face.jpg + ref_outfit.png)

```
Create a character reference sheet of one man, VICKEY, the street-gang boss of a realistic 2D beat 'em up video game.

CHARACTER (keep exactly): the man in the attached face photo: same face, same black rectangular glasses, same short black hair, same light-brown skin; a Nepali man in his mid thirties, about 175 cm, a big heavy-set build: broad shoulders, thick arms, a solid belly (a street boss, not a bodybuilder). OUTFIT exactly like the attached old game sprites: a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots. No weapons, no jewelry,
no hat, no text.

LAYOUT: one 4:3 landscape image, highest resolution, 8 full-body views in a 4-column x 2-row grid, each view centred in
its own equal cell with empty space around it, nothing overlapping:
Row 1: (1) front view standing relaxed, arms by his sides, (2) three-quarter front view facing right,
(3) full right-side profile facing right, (4) back view.
Row 2: (5) fighting stance facing right, three-quarter side view, left foot forward, fists up; (6) the same stance,
slightly more side-on; (7) head and shoulders close-up, front, a smug menacing smile; (8) head and shoulders close-up,
right profile.

STYLE: photorealistic, cinematic, sharp focus, soft key light from the upper left, same lighting in every view.
BACKGROUND: flat pure chroma-key green (#00FF00) everywhere, no gradient, no floor, no shadow on the ground, no text,
no labels, no grid lines. Clean crisp edges around the body, hair and glasses with NO white outline, halo or glow.
```

---

## Prompt 1: guard loop + block

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-8, a seamless boss fighting-stance loop: a heavy brawler's stance, left foot forward, knees soft, both
fists up at chin height, shoulders rolled forward, a confident menacing look over his glasses, a slow heavy bounce.
1. Guard stance, weight balanced.
2. Sinking slightly on the beat.
3. Lowest point of the bounce, shoulders rolling.
4. Rising back up.
5. Highest point, a small roll of the neck.
6. Settling back down.
7. Fists tightening, a small forward lean.
8. In-between that loops smoothly back into frame 1.
FRAMES 9-12, block:
9. Starting to block: both forearms rising.
10. Full block: both forearms stacked in front of his face, elbows tight, chin tucked, knees bent.
11. Block absorbing a hit: pushed back a few centimetres, grimacing, still covered.
12. Lowering the arms, back toward the guard of frame 1.
```

Save it as `vickey_01.png`.

---

## Prompt 2: walk (strict: the legs must swap)

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one wide landscape image at the highest resolution, exactly 12 frames in a
6-column x 2-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The viewer sees his LEFT side; his near leg is his left leg.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

A heavy, swaggering boss walk forward, fists loose and low, shoulders swaying with each step.
ROW 1 (frames 1-6), his NEAR (left, lit) leg steps forward:
1. WIDEST STRIDE: NEAR leg far in FRONT, heel touching down, toes up; FAR leg far BEHIND on its toes.
2. Near foot flat under the front of his body; far heel lifting high behind him.
3. FAR foot LIFTED off the ground, knee bent, swinging forward; near leg straight under his hips; body lowest.
4. PASSING POSE: far knee level with the near knee, far foot in the air beside the near ankle.
5. Far foot in the air AHEAD of the near leg, far knee rising; near leg pushing off, its heel lifting.
6. Far foot reaching forward just above the ground; near leg far behind on its toes.
ROW 2 (frames 7-12), the mirror half: his FAR leg steps forward:
7. WIDEST STRIDE: FAR leg far in FRONT, heel touching down; NEAR leg far BEHIND on its toes.
8. Far foot flat; near heel lifting high behind him.
9. NEAR foot LIFTED off the ground, knee bent, swinging forward; far leg straight under his hips; body lowest.
10. PASSING POSE: near knee level with the far knee, near foot in the air beside the far ankle.
11. Near foot in the air AHEAD of the far leg; far leg pushing off, its heel lifting.
12. Near foot reaching forward just above the ground, flowing back into frame 1.

CHECK before sending: frame 1 has the near leg IN FRONT, frame 7 has it BEHIND.
```

Save it as `vickey_02.png`.

---

## Prompt 3: jab + cross

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-6, a heavy left jab to the face:
1. Guard stance.
2. Small step in with the left foot, left shoulder turning in.
3. Left fist driving forward.
4. IMPACT: left arm fully extended forward at face height, fist closed, right fist guarding his chin.
5. Pulling the left fist back.
6. Back in the guard.
FRAMES 7-12, a big right cross:
7. Guard, weight shifting onto the back (right) foot.
8. Hips and shoulders starting to turn, right heel lifting.
9. Right fist travelling forward past his chin.
10. IMPACT: right arm fully extended forward at face height, whole body turned into it, back heel up.
11. Pulling back.
12. Back in the guard.
```

Save it as `vickey_03.png`.

---

## Prompt 4: double-fist hammer (ground slam)

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES: his heavy move, also his COMBO BREAKER: both fists locked together raised high over his head, then
smashed down to the ground in front of him so hard the heroes are knocked off their feet.
1. Guard stance.
2. Stepping forward with the left foot, both hands coming together.
3. Fingers interlocked into one big double fist, rising past his chest.
4. Double fist high above his head, arms straight, back arched, up on his toes, furious face.
5. Holding at the top for a beat, the whole body tensed.
6. Starting to swing down, knees bending.
7. IMPACT: the double fist smashing down to the ground right in front of his left foot, deep squat, back bent
   forward, arms straight down.
8. Holding the impact, fists on the ground.
9. Pushing back up.
10. Standing, rolling his shoulders.
11. Fists back up.
12. Back in the guard stance of frame 1.
```

Save it as `vickey_04.png`.

---

## Prompt 5: shoulder charge (bull rush)

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-4, wind-up; FRAMES 5-10, a looping charging run; FRAMES 11-12, recovery. He charges head-down like a bull
with his left shoulder leading.
1. Guard stance.
2. Dropping low, left shoulder turning forward, fists tucked to his chest.
3. Head down, back foot digging in.
4. Exploding forward, first step.
5. Running charge: left shoulder forward, head down, body leaning forward 30 degrees, NEAR leg forward.
6. Running charge, legs passing.
7. Running charge, FAR leg forward.
8. Running charge, legs passing.
9. Running charge, NEAR leg forward again (loops back to 5).
10. Running charge, legs passing.
11. Skidding to a stop, leaning back, heels dug in.
12. Standing back up into the guard.
```

Save it as `vickey_05.png`.

---

## Prompt 6: front push kick

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES: a big heavy push kick with the right boot to the stomach (a "teep"), arms up for balance.
1. Guard stance.
2. Weight shifting onto the left leg.
3. Right knee chambering up high in front of his belly.
4. Leg starting to extend.
5. IMPACT: right leg fully extended straight forward at stomach height, sole of the boot flat, leaning back a little.
6. Holding the extension.
7. Knee coming back to the chamber.
8. Right boot lowering.
9. Boot landing.
10. Weight settling.
11. Fists up.
12. Back in the guard stance of frame 1.
```

Save it as `vickey_06.png`.

---

## Prompt 7: whistle for his minions

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES: he calls his gang: he puts two fingers of his right hand in his mouth and blows a loud whistle, then waves
his minions in with a big sweep of the arm.
1. Guard stance.
2. Straightening up, right hand rising toward his face.
3. Two fingers (index and middle) at his lips.
4. WHISTLE: two fingers in his mouth, cheeks puffed, chest out, head tilted slightly back, eyes narrowed.
5. Whistle continues, leaning back a little more.
6. Whistle continues, the left hand on his hip.
7. Hand coming away from his mouth, a smug grin.
8. Right arm sweeping out and forward, palm open, "come on!".
9. Arm fully forward, waving them in, the hand beckoning.
10. Second wave of the hand.
11. Arm coming back, fists closing.
12. Back in the guard stance of frame 1.
```

Save it as `vickey_07.png`.

---

## Prompt 8: hurt

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-3, hit in the face: 1 head snapping back, glasses askew; 2 staggering back half a step; 3 recovering.
FRAMES 4-6, hit in the stomach: 4 doubling over, arms around the belly; 5 bent over, gasping; 6 straightening up.
FRAMES 7-12, a heavy hit: 7 the whole body knocked back, arms flung out; 8 stumbling back on his heels; 9 almost
falling, arms windmilling; 10 catching his balance; 11 shaking his head; 12 back in the guard, angry.
```

Save it as `vickey_08.png`.

---

## Prompt 9: knockdown

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-9, knocked off his feet and falling backward (away from the viewer's right, toward the left of the cell):
1. Hit hard, head and shoulders thrown back.
2. Feet leaving the ground.
3. Airborne, body tilting back, arms flung up.
4. Falling, body almost horizontal.
5. Back hitting the ground.
6. Bouncing slightly, legs up.
7. Settling flat on his back.
8. Lying flat, arms out.
9. Lying, head rolling to the side.
FRAMES 10-11, lying on his back, groaning (a two-frame loop, chest rising and falling, a hand twitching).
FRAME 12, knocked out cold: flat on his back, eyes closed, glasses crooked, arms limp.
```

Save it as `vickey_09.png`.

---

## Prompt 10: get up

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES: getting back up from lying flat on his back to the guard, always in side view (never facing the camera):
1. Lying flat on his back.
2. Rolling onto his side, toward the viewer's right.
3. Pushing up on one hand.
4. On hands and knees.
5. One knee up, one hand on that knee.
6. Pushing himself up off the knee.
7. Half standing, bent over.
8. Standing, still bent, a hand on his back.
9. Straightening up, cracking his neck.
10. Pushing his glasses back up his nose.
11. Raising his fists.
12. Back in the guard stance.
```

Save it as `vickey_10.png`.

---

## Prompt 11: taunt (idle trick)

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES: what he does when he stands still for a moment: he cracks his knuckles, pushes his glasses up and
beckons the hero to come at him.
1. Guard stance.
2. Lowering the fists, lacing his fingers together in front of his chest.
3. Pushing the laced hands forward, cracking the knuckles.
4. Hands apart, rolling the shoulders.
5. Right hand rising to his face.
6. Pushing his glasses up his nose with one finger, a cold stare.
7. Hand lowering.
8. Left hand forward, palm up.
9. Curling the fingers twice: "come here".
10. Second curl, a smirk.
11. Fists coming back up.
12. Back in the guard stance of frame 1.
```

Save it as `vickey_11.png`.

---

## Prompt 12: laugh / victory

```
Using the attached VICKEY master reference and face photo, keep his face, glasses, hair, build and outfit exactly identical (a maroon-red knee-length Nepali kurta with a small gold diamond (lattice) pattern all over, a short mandarin collar with a few buttons at the neck, the sleeves rolled up to just below the elbow showing grey inner cuffs; dark indigo jeans; brown leather boots). He holds no weapon.

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, boots on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
No weapons, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no dust, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp
focus, soft key light from the upper left. Crisp clean edges around the body, hair and glasses with NO white outline,
halo or glow.

FRAMES 1-10, played once when a hero falls: he throws his head back and laughs, then flexes; FRAMES 11-12 a loop.
1. Guard stance, relaxing.
2. Straightening up, a grin starting.
3. Head tilting back, laughing, hands on his belly.
4. Laughing harder, shoulders shaking.
5. Laughing, leaning back.
6. Wiping a tear from under his glasses.
7. Pointing down at the fallen hero (toward the right), still grinning.
8. Fists to his hips, chest out.
9. Both arms raised in a double biceps flex.
10. Arms crossed over his chest, chin up.
11. Arms crossed, a small proud nod.
12. Arms crossed, chin up (loops with 11).
```

Save it as `vickey_12.png`.
