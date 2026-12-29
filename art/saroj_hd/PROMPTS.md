# Saroj HD sprite prompts (Nano Banana)

13 images in total: 1 master reference + 12 animation sheets of 12 frames each = **144 new frames**
(today Saroj has 28, several of them reused for different moves).

## How to run them

1. Open **one** Nano Banana chat and keep using it for all 13 prompts (it remembers the character).
2. **Prompt 0:** attach `ref_face.jpg` (his face) and `ref_outfit.png` (his outfit), then paste Prompt 0.
   Save the result as `saroj_00_master.png`. If the face or outfit is off, regenerate until it looks right, because
   every later sheet copies this one.
3. **Prompts 1–12:** attach `saroj_00_master.png` + `ref_face.jpg` to **every** prompt, then paste it.
   Save each result as `saroj_01.png` … `saroj_12.png` (the sheet numbers below).
4. Choose the **largest size / 4K** and **4:3 landscape** if the app asks.
5. Reject and regenerate a sheet if:
   - a frame touches or overlaps another frame;
   - feet or head are cut off;
   - the background isn't flat green, or there is a floor shadow;
   - he has a white outline or glow around him;
   - his jacket colour or face changes between frames.
6. Put the finished files in `C:\Users\logon\Downloads\Saroj\` and tell me. I'll cut them into frames, remove the
   green, match every frame to the same height and wire them into the game.

---

## Prompt 0: master reference (attach ref_face.jpg + ref_outfit.png)

```
Create a character reference sheet of one man, SAROJ, for a realistic 2D beat 'em up video game.

CHARACTER (keep exactly): the man in the attached face photo — same face, same eyes, same smile lines, same
short black hair with faded sides and a combed-back top, thin moustache and short goatee, warm light-brown
skin, Nepali man in his early 30s, about 175 cm, athletic martial-artist build. OUTFIT exactly like the
attached outfit image: olive-green quilted bomber jacket worn open with ribbed cuffs and hem, plain black
crew-neck T-shirt, dark charcoal slim cargo trousers, brown leather lace-up combat boots. No gloves, no
weapons, no headband, no jewelry, no logos.

LAYOUT: one 4:3 landscape image, highest resolution, 8 full-body views in a 4-column x 2-row grid, each view
centred in its own equal cell with empty space around it, nothing overlapping:
Row 1: (1) front view standing relaxed, (2) three-quarter front view facing right, (3) full right-side
profile facing right, (4) back view.
Row 2: (5) fighting guard stance facing right, three-quarter side view, left foot forward, fists up at chin
height; (6) the same guard stance, slightly more side-on; (7) head and shoulders close-up, front; (8) head
and shoulders close-up, right profile.

STYLE: photorealistic, cinematic, sharp focus, soft key light from the upper left, same lighting in every
view. BACKGROUND: flat pure chroma-key green (#00FF00) everywhere, no gradient, no floor, no shadow on the
ground, no text, no labels, no grid lines. Clean crisp edges around the body and hair with NO white outline,
halo or glow.
```

---

## Rules pasted into every sheet (already included in each prompt below)

Each prompt below already includes the full rules, so every prompt can be pasted on its own.

---

## Prompt 1: idle stance loop + block

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view (chest turned slightly toward the viewer). Same camera distance and same size in every frame: when
standing he is 80% of the cell height, feet on the same baseline. Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, so they play back smoothly; feet stay planted (no sliding) and
his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES:
1. Fighting guard stance: left foot forward, knees softly bent, weight centred, left fist forward at chin
   height, right fist guarding his jaw, elbows tucked, eyes on the opponent.
2. Same stance breathing in: chest rises, shoulders lift very slightly.
3. Top of the breath, a light bounce up onto the balls of his feet.
4. Coming down from the bounce, knees bending a little more.
5. Lowest point of the bounce, fists dip 2 cm.
6. Rising again, shoulders rolling slightly forward.
7. Nearly back to frame 1.
8. In-between that loops smoothly back into frame 1.
9. Starting to block: both forearms rising from the guard.
10. Full high block: both forearms vertical in front of his face, elbows tucked, chin down, knees bent.
11. Block absorbing a hit: pushed back a few centimetres, eyes squinting, shoulders tensed, feet planted.
12. Lowering the arms back toward the guard of frame 1.
```

---

## Prompt 2: walk cycle

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view (chest turned slightly toward the viewer). Same camera distance and same size in every frame: when
standing he is 80% of the cell height, feet on the same baseline. Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, so they play back smoothly; feet stay planted (no sliding) and
his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: one complete, seamless walk cycle of a confident street fighter walking forward (to the right) with a
relaxed guard: fists loosely up at chest height and kept there (the hands do NOT pump up and down), a gentle
natural shoulder sway, steady head height with only a slight bob.
1. Right foot reaches forward, heel just touching the ground, left foot behind on its toes (contact).
2. Weight settling onto the right foot.
3. Down position: right knee bent taking the weight, body at its lowest.
4. Passing: left foot swinging past the right ankle.
5. Up position: body at its highest, left leg swinging forward.
6. Left leg reaching forward.
7. Left foot reaches forward, heel just touching the ground, right foot behind on its toes (contact).
8. Weight settling onto the left foot.
9. Down position: left knee bent, body at its lowest.
10. Passing: right foot swinging past the left ankle.
11. Up position: body at its highest, right leg swinging forward.
12. Right leg reaching forward, flowing seamlessly back into frame 1.
```

---

## Prompt 3: jab and cross (punch 1 and punch 2)

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell (leave room for the extended arm).
Full body head to boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic
beat 'em up three-quarter side view (chest turned slightly toward the viewer). Same camera distance and same
size in every frame: when standing he is 80% of the cell height, feet on the same baseline. Consecutive frames
are small, even steps of one continuous motion like 24 fps animation, so they play back smoothly; feet stay
planted (no sliding) and his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-6, fast left jab:
1. Fighting guard stance, left foot forward, fists at chin height.
2. Small step-in, front shoulder starting to turn, left fist leaving the chin.
3. Left arm half extended, fist turning over.
4. IMPACT: left arm fully straight at chin height, shoulder covering his chin, right fist guarding his jaw.
5. Left fist snapping back halfway.
6. Back in the guard stance of frame 1.
FRAMES 7-12, powerful right cross:
7. Guard stance, weight loading onto the back foot.
8. Back foot pivoting on the ball, hips starting to rotate, right fist starting forward.
9. Right arm half extended, left fist pulled back to the chin.
10. IMPACT: right arm fully straight at chin height, full hip and shoulder rotation, back heel lifted, chin
    tucked behind the right shoulder.
11. Right fist retracting halfway, hips turning back.
12. Back in the guard stance.
```

---

## Prompt 4: finisher uppercut (punch 3)

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view (chest turned slightly toward the viewer). Same camera distance and same size in every frame: when
standing he is 80% of the cell height, feet on the same baseline. Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, so they play back smoothly; feet stay planted (no sliding) and
his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: the combo finisher, a devastating rising right uppercut.
1. Guard stance.
2. Dropping into a deep crouch, right fist lowering to his hip, eyes fixed forward.
3. Deepest crouch, coiled like a spring, right shoulder dipped.
4. Legs starting to drive up, right fist starting to rise.
5. Right fist rising past his chest, hips exploding upward.
6. IMPACT: right uppercut fully extended above head height, body rising onto his toes, left fist guarding.
7. Peak of the follow-through, heels off the ground, fierce expression.
8. Fist starting to come down, heels landing.
9. Settling, knees bending to absorb.
10. Arms coming back toward the guard.
11. Almost in guard, a short exhale.
12. Back in the guard stance of frame 1.
```

---

## Prompt 5: high side kick

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell (leave room for the extended leg).
Full body head to boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic
beat 'em up three-quarter side view (chest turned slightly toward the viewer). Same camera distance and same
size in every frame: when standing he is 80% of the cell height, feet on the same baseline. Consecutive frames
are small, even steps of one continuous motion like 24 fps animation, so they play back smoothly; the
standing foot stays planted (no sliding) and his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a fast, clean martial-arts high side kick with the right leg.
1. Guard stance.
2. Weight shifting onto the front (left) leg.
3. Right knee chambering up to waist height.
4. Knee up at chest height, hips starting to turn sideways.
5. Leg starting to extend, heel leading.
6. IMPACT: full side kick at head height, leg straight, heel leading, torso leaning back for balance, fists
   guarding his face.
7. Holding the extension a moment longer, perfectly balanced.
8. Re-chambering: knee pulled back to the chest.
9. Knee still high, foot coming down.
10. Foot lowering toward the ground in front.
11. Foot landing forward, weight settling.
12. Back in the guard stance of frame 1.
```

---

## Prompt 6: jump (take-off, air, landing)

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view (chest turned slightly toward the viewer). Same camera distance and same size in every frame (standing
height 80% of the cell height). Keep him vertically centred in every cell; do NOT move him up the cell for
the airborne frames, the game moves him. Consecutive frames are small, even steps of one continuous motion like
24 fps animation, and his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: an athletic vertical fighting jump.
1. Guard stance, starting to bend the knees.
2. Deep crouch, arms dropping back, ready to spring.
3. Take-off: legs extending, toes just leaving the ground, arms swinging up.
4. Rising: knees starting to tuck.
5. Rising tuck, fists up at the chest.
6. Apex: compact tuck, knees high, fists in guard.
7. Starting to descend, legs beginning to open.
8. Descending: legs extending down.
9. Just before landing: legs nearly straight, toes pointing down, arms out for balance.
10. Landing impact: knees bending.
11. Deep landing crouch absorbing the fall.
12. Rising back into the guard stance.
```

---

## Prompt 7: flying kick and diving air punch

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell (leave room for the extended leg and
arm). Full body in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em
up three-quarter side view. Same camera distance and same body size in every frame as the other sheets (when
standing he would be 80% of the cell height). He is in mid-air in all frames: keep him centred in each cell.
Consecutive frames are small, even steps of one continuous motion like 24 fps animation, and his proportions
never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-6, flying side kick in mid-air:
1. Airborne tuck, knees up, fists in guard.
2. Right knee chambering toward the chest, body starting to turn sideways.
3. Right leg extending forward and slightly downward.
4. IMPACT: full flying side kick, right leg straight, heel leading, body leaning back almost diagonal, left
   leg tucked under, fists guarding.
5. Holding the kick, jacket flowing back.
6. Pulling the leg back into the airborne tuck.
FRAMES 7-12, diving air punch:
7. Airborne tuck, fists up.
8. Drawing the right fist back by his ear, left arm forward for aim.
9. Body tilting forward, right fist driving forward and down at about 30 degrees.
10. IMPACT: right arm fully extended forward-down, body diving behind the fist, legs trailing behind.
11. Holding the punch.
12. Pulling back into the airborne tuck.
```

---

## Prompt 8: special move, Dragon Whirlwind

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view. Same camera distance and same size in every frame (standing height 80% of the cell height); keep him
vertically centred, the game moves him for airborne frames. Consecutive frames are small, even steps of one
continuous motion like 24 fps animation, and his proportions never change. No energy effects, fire or glow,
the game adds those.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: his signature special, a spinning jump tornado kick flurry ending in a palm strike.
1. Low gathering crouch, arms pulled in, intense focus.
2. Springing up and starting to spin, back shoulder turning toward the camera.
3. A quarter turn, his back partly toward the viewer, left leg lifting.
4. Half turn: back to the viewer, jacket flaring out.
5. Three-quarter turn, right leg whipping around.
6. IMPACT: tornado kick fully extended to the right at head height.
7. Spinning again, leg pulled in.
8. Second IMPACT: another spinning kick extended to the right, slightly lower.
9. Landing low, one hand near the ground.
10. Powerful right palm thrust forward from a low wide horse stance.
11. Holding the palm strike, fierce expression.
12. Rising back into the guard stance.
```

---

## Prompt 9: getting hit (light, body, heavy stagger)

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view. Same camera distance and same size in every frame: when standing he is 80% of the cell height, feet on
the same baseline. Each hit comes from the RIGHT (in front of him). Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, and his proportions never change. No blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-3, punched in the face:
1. Head snapping back, eyes shut, face grimacing, fists flying open.
2. Peak of the recoil, leaning back.
3. Recovering forward toward the guard.
FRAMES 4-6, hit in the stomach:
4. Doubling over, both hands to the stomach, mouth open.
5. Most bent over, knees buckling slightly.
6. Straightening up, one arm still over the stomach.
FRAMES 7-12, heavy hit stagger backward:
7. Big impact: whole body jolted back, arms thrown out, a foot leaving the ground.
8. Stumbling one step backward (to the left), arms flailing.
9. Second stumbling step, torso leaning back.
10. Catching his balance, knees bent, arms out.
11. Shaking it off, fists coming back up.
12. Back in a guard stance, breathing hard.
```

---

## Prompt 10: knocked down, lying on the ground

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. His whole body is visible in every
frame, never cropped. Side view at eye level. Same camera distance and same body size as the other sheets (when
standing he would be 80% of the cell height), so the body lying flat is as long as he is tall. He was hit from
the RIGHT, so he flies to the LEFT and lands on his back with his HEAD ON THE LEFT and his FEET ON THE RIGHT.
Consecutive frames are small, even steps of one continuous motion like 24 fps animation, and his proportions
never change. No blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES:
1. Hit by a huge blow: body bending backward, feet leaving the ground, face in pain.
2. Launched backward through the air, body tilted about 30 degrees, arms flung forward.
3. Tilted about 50 degrees, legs rising.
4. Almost horizontal in mid-air, back toward the ground.
5. Dropping toward the ground, shoulders lowest.
6. Back slamming into the ground, legs still up.
7. Small bounce: body lifted slightly off the ground, limbs loose.
8. Landing again, flat.
9. Sliding to a stop on his back.
10. Lying flat on his back, head on the left, one knee slightly bent, groaning.
11. Lying, chest heaving, head turned slightly, dazed.
12. Lying completely still, eyes closed, arms limp (knocked out).
```

---

## Prompt 11: getting up

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. His whole body is visible in every
frame, never cropped. Side view at eye level, he ends up facing RIGHT. Same camera distance and same body size
as the other sheets: standing he is 80% of the cell height, and lying flat his body is as long as he is tall.
He starts lying on his back with his HEAD ON THE LEFT and FEET ON THE RIGHT. All frames share the same ground
baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation, and his
proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a tough fighter getting back up after a knockdown.
1. Lying flat on his back, head on the left.
2. Opening his eyes, lifting his head.
3. Rolling slightly onto his side, one hand pressing the ground.
4. Up on one elbow.
5. Pushing up with both hands into a sitting position.
6. Getting a foot under him, onto one knee.
7. On one knee, hand on his thigh, pushing up.
8. Rising halfway, body bent forward.
9. Almost standing, shaking his head clear.
10. Standing, rolling his shoulders.
11. Raising his fists.
12. Back in the fighting guard stance facing right (left foot forward, fists at chin height).
```

---

## Prompt 12: victory

```
Using the attached SAROJ master reference and face photo, keep his face, hair, build and outfit exactly
identical (olive-green quilted bomber jacket open, black T-shirt, dark charcoal cargo trousers, brown leather
lace-up boots).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible
cell with clear empty margin; no part of him crosses into another cell. Full body head to boots in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side
view (chest turned slightly toward the viewer). Same camera distance and same size in every frame: when
standing he is 80% of the cell height, feet on the same baseline. Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, so they play back smoothly; feet stay planted (no sliding) and
his proportions never change.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion
blur, no dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a stage-clear victory pose.
1. Guard stance.
2. Dropping the guard, relaxing.
3. Tilting his head to crack his neck.
4. Right fist starting to rise.
5. Fist pump: right fist raised high above his head.
6. Holding the raised fist, a confident smile.
7. Holding, smile widening.
8. Lowering the fist.
9. Brushing dust off his jacket shoulder.
10. Straightening the jacket collar with both hands.
11. Crossing his arms, confident smirk.
12. Arms crossed, holding the pose.
```
