# Manoj HD sprite prompts (Nano Banana)

16 images in total: 1 master reference + 15 animation sheets of 12 frames each = **180 new frames**
(today Manoj has 72, made in different batches, so his face, hair and kit change between moves).

## How to run them

1. Open **one** Nano Banana chat and keep using it for all 16 prompts.
2. **Prompt 0:** attach `ref_face.jpg` (his face) and `ref_kit.png` (his kit), then paste Prompt 0.
   Save the result as `manoj_00_master.png`. Regenerate until the face and kit are right, because every later sheet
   copies it.
3. **Prompts 1–15:** attach `manoj_00_master.png` + `ref_face.jpg` to **every** prompt, then paste it.
   Save each result as `manoj_01.png` … `manoj_15.png` (the sheet numbers below).
4. Choose the **largest size / 4K** and **4:3 landscape** if the app asks.
5. **Most important rule: there must be NO football in any frame.** The game draws the ball itself and moves it in time
   with his feet. If a ball appears anywhere in a sheet, regenerate that sheet.
6. Also regenerate a sheet if:
   - a frame touches or overlaps another frame;
   - feet or head are cut off;
   - the background isn't flat green, or there is a floor shadow;
   - he has a white outline or glow;
   - his face, hair or kit changes between frames.
7. Put the finished files in `C:\Users\logon\Downloads\Manoj\` and tell me.

---

## Prompt 0: master reference (attach ref_face.jpg + ref_kit.png)

```
Create a character reference sheet of one man, MANOJ, a street-fighting footballer for a realistic 2D beat 'em up
video game.

CHARACTER (keep exactly): the man in the attached face photo — same face, same eyes and smile, same thick black hair
swept back and to the side with a little grey at the temples, clean-shaven, warm light-brown skin, Nepali man around
40, about 172 cm, fit athletic footballer's build with strong legs. KIT exactly like the attached kit image: plain red
short-sleeved football jersey with a thin round collar and a small gold crest on the left chest, red football
shorts, red knee-high football socks, black football boots with red stripes and studs. No ball, no gloves, no shin
pads showing, no headband, no jewelry, no sponsor text.

LAYOUT: one 4:3 landscape image, highest resolution, 8 full-body views in a 4-column x 2-row grid, each view centred in
its own equal cell with empty space around it, nothing overlapping:
Row 1: (1) front view standing relaxed, (2) three-quarter front view facing right, (3) full right-side profile facing
right, (4) back view.
Row 2: (5) ready stance facing right, three-quarter side view, light on his toes, knees bent, fists loosely up like a
fighter; (6) the same ready stance, slightly more side-on; (7) head and shoulders close-up, front; (8) head and
shoulders close-up, right profile.

STYLE: photorealistic, cinematic, sharp focus, soft key light from the upper left, same lighting in every view.
BACKGROUND: flat pure chroma-key green (#00FF00) everywhere, no gradient, no floor, no shadow on the ground, no text,
no labels, no grid lines. Clean crisp edges around the body and hair with NO white outline, halo or glow.
```

---

## Rules (already included in every prompt below)

Each prompt below includes the full rules, so every prompt can be pasted on its own.

---

## Prompt 1: ready stance loop + block

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; feet stay planted (no sliding) and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: the game draws the ball separately, so where his foot would touch the
ball he touches empty space.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES:
1. Ready stance: a footballer's fighting stance, light on the balls of his feet, knees bent, weight forward, fists
   loosely up at chest height, the front (right) foot slightly forward and lifted a little as if resting near a ball
   on the ground in front of him, eyes on the opponent.
2. Small bounce up on his toes.
3. Top of the bounce.
4. Coming down, knees bending.
5. Lowest point, weight shifting slightly onto the back foot.
6. Bouncing up again, shoulders rolling.
7. Nearly back to frame 1.
8. In-between that loops smoothly back into frame 1.
9. Starting to block: forearms rising.
10. Full block: both forearms crossed in front of his chest and face, elbows tucked, knees bent, chin down.
11. Block absorbing a hit: pushed back a few centimetres, wincing, feet planted.
12. Arms lowering back toward the ready stance of frame 1.
```

---

## Prompt 2: dribbling jog

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell
height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly, and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: the game draws the ball separately, so where his foot would touch the
ball he touches empty space.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: one complete, seamless cycle of a skilled footballer jogging forward (to the right) while dribbling an
invisible ball close to his feet: short quick steps, head up, arms swinging naturally and low for balance, upper body
slightly forward. He nudges the (invisible) ball forward with the inside of his right foot on frame 1 and again with
the outside of his right foot on frame 7.
1. Right foot reaching forward low, inside of the foot touching the ground in front (dribble touch), left foot behind.
2. Pushing off, right foot returning to the ground.
3. Down position: right leg taking the weight, body lowest.
4. Passing: left leg swinging past.
5. Up position: body highest, left leg swinging forward.
6. Left foot landing in front.
7. Right foot flicking forward with the outside of the boot (second dribble touch), left leg taking the weight.
8. Right foot returning to the ground.
9. Down position: body lowest.
10. Passing: right leg swinging past.
11. Up position: body highest, right leg swinging forward.
12. Right leg reaching forward, flowing seamlessly back into frame 1.
```

---

## Prompt 3: jab and hook (punch 1 and punch 2)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the extended arm). Full body head
to boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up
three-quarter side view (chest turned slightly toward the viewer). Same camera distance and same size in every frame:
when standing he is 80% of the cell height, feet on the same baseline. Consecutive frames are small, even steps of
one continuous motion like 24 fps animation, so they play back smoothly; feet stay planted (no sliding) and his
proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-6, quick left jab (a scrappy street punch, not a boxer's):
1. Ready stance, light on his toes, fists at chest height.
2. Small step in, left shoulder turning, left fist leaving his chest.
3. Left arm half extended.
4. IMPACT: left arm fully straight at chin height, right fist guarding his face.
5. Left fist snapping back halfway.
6. Back in the ready stance.
FRAMES 7-12, swinging right hook:
7. Ready stance, weight loading onto the back foot.
8. Hips and shoulders starting to rotate, right elbow lifting, right fist swinging wide.
9. Right fist arcing around at head height, left fist pulled back to guard.
10. IMPACT: right hook fully landed in front of him at head height, elbow bent at 90 degrees, full body rotation,
    back heel lifted.
11. Follow-through, body turned, fist past centre.
12. Back in the ready stance.
```

---

## Prompt 4: shoulder charge (punch 3 finisher)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view. Same camera
distance and same size in every frame: when standing he is 80% of the cell height, feet on the same baseline.
Consecutive frames are small, even steps of one continuous motion like 24 fps animation, so they play back smoothly,
and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: the combo finisher, a brutal football shoulder charge that barges the opponent off his feet.
1. Ready stance.
2. Dropping his weight, left shoulder turning forward, arms tucking in.
3. Explosive first step forward, body low, left shoulder leading.
4. Second driving step, body leaning hard into the charge, head tucked.
5. IMPACT: left shoulder and upper arm slamming forward, whole body weight behind it, back leg fully extended.
6. Peak of the impact, a powerful drive through the target, fierce expression.
7. Follow-through, front foot planting.
8. Absorbing the stop, knees bent.
9. Straightening up, rolling the shoulder.
10. Stepping back, arms coming up.
11. Almost in the ready stance.
12. Back in the ready stance of frame 1.
```

---

## Prompt 5: kick 1, instep drive shot

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the swinging leg). Full body head
to boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up
three-quarter side view. Same camera distance and same size in every frame: when standing he is 80% of the cell
height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; the planted foot stays planted and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: the game draws the ball separately, so at the contact frame his boot
strikes empty space just above the ground in front of him.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a classic powerful instep drive (laces shot) with the right foot along the ground.
1. Ready stance, eyes down at the spot in front of his feet.
2. Short approach step with the left foot.
3. Left foot planting beside the (invisible) ball spot, right leg swinging back, knee bent, arms out for balance.
4. Right leg at full back-swing, body leaning slightly back.
5. CONTACT: right boot whipping through low in front of him, laces striking just above the ground, knee over the
   strike point, left arm out wide.
6. Follow-through: right leg swinging up and forward to waist height.
7. Full follow-through: right leg high in front, body leaning back, arms out.
8. Leg coming down.
9. Right foot landing forward.
10. Settling his weight, watching the shot.
11. Arms coming back up.
12. Back in the ready stance of frame 1.
```

---

## Prompt 6: kick 2, side-foot power drive

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the swinging leg). Full body head
to boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up
three-quarter side view. Same camera distance and same size in every frame: when standing he is 80% of the cell
height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; the planted foot stays planted and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: at the contact frame his boot strikes empty space just above the
ground in front of him.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: an aggressive side-foot power drive with the right foot, hips opening, a low skimming shot.
1. Ready stance.
2. Quick hop step, left foot moving forward.
3. Left foot planting firmly, hips opening sideways, right leg turning out from the hip, foot angled sideways.
4. Right leg drawn back and out, inside of the boot facing forward, arms wide.
5. CONTACT: inside of the right boot driving forward low just above the ground, ankle locked, body over the strike.
6. Follow-through: right leg pushing through low and straight toward the target.
7. Leg extended forward at knee height, body leaning into the shot.
8. Right foot landing in front.
9. Weight transferring forward, a small skip.
10. Steadying, eyes following the shot.
11. Arms coming back up.
12. Back in the ready stance of frame 1.
```

---

## Prompt 7: kick 3, thunderous volley

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the high leg). Full body head to
boots in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter
side view. Same camera distance and same size in every frame: when standing he is 80% of the cell height, feet on the
same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation, so they play
back smoothly; the planted foot stays planted and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: at the contact frame his boot strikes empty space at knee height in
front of him.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a thunderous full-power volley with the right foot and a huge high follow-through, the hardest shot he has.
1. Ready stance.
2. Leaning back slightly, eyes tracking something dropping in front of him.
3. Left foot planting, right leg swinging far back, knee bent, arms flung wide.
4. Maximum wind-up: body coiled, right leg cocked behind him.
5. CONTACT: right boot smashing through at knee height in front of him, laces locked, body leaning back.
6. Follow-through: right leg exploding upward past waist height.
7. Huge follow-through: right leg above head height, body leaning far back, almost off the ground, arms out.
8. Leg starting to come down, hopping on the left foot.
9. Landing on the right foot, momentum carrying him forward.
10. Recovering his balance, a fierce look.
11. Arms coming back up.
12. Back in the ready stance of frame 1.
```

---

## Prompt 8: bicycle kick (the 4-hit finisher)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never
cropped. Side view at eye level. He starts facing RIGHT. Same camera distance and same body size in every frame (when
standing he is 80% of the cell height). Keep him vertically centred in every cell even in mid-air; the game moves him
up and down. Consecutive frames are small, even steps of one continuous motion like 24 fps animation, and his
proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: at the contact frame his foot strikes empty space above his head.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a spectacular overhead bicycle kick (the scissor kick over his own head), shot toward the RIGHT.
1. Ready stance, looking up at something above him.
2. Crouching, gathering to jump, arms swinging back.
3. Springing up off the left foot, left knee driving up, body starting to tip backward.
4. Airborne, body tilting back about 45 degrees, left leg high, arms out for balance.
5. Body almost horizontal in mid-air, back toward the ground, right leg whipping up past the left (scissor).
6. CONTACT: fully inverted scissor, right foot striking high above his head toward the right, left leg dropping,
   arms out wide, eyes on the strike.
7. Follow-through: right leg past vertical, body still horizontal in mid-air.
8. Falling: arms reaching down to break the fall.
9. Landing on his hands and upper back, legs coming over.
10. Rolling onto his side.
11. Springing up onto one knee.
12. Back on his feet in the ready stance facing right.
```

---

## Prompt 9: jump (take-off, air, landing)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view. Same camera
distance and same size in every frame (standing height 80% of the cell height). Keep him vertically centred in every
cell; do NOT move him up the cell for the airborne frames, the game moves him. Consecutive frames are small, even
steps of one continuous motion like 24 fps animation, and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: an explosive footballer's jump, like rising for a header.
1. Ready stance, bending the knees.
2. Deep crouch, arms swinging back.
3. Take-off: legs extending, toes leaving the ground, arms swinging up.
4. Rising, knees starting to lift.
5. Rising, arms up for balance, chest forward.
6. Apex: body stretched tall, knees slightly bent, arms out, eyes forward.
7. Starting to descend.
8. Descending: legs reaching down.
9. Just before landing: legs nearly straight, toes pointing down.
10. Landing impact: knees bending.
11. Deep landing crouch.
12. Rising back into the ready stance.
```

---

## Prompt 10: aerial volley smash and flying header

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the extended leg and body). Full
body in every frame, never cropped. Side view at eye level, he faces RIGHT. Same camera distance and same body size in
every frame as the other sheets (when standing he would be 80% of the cell height). He is in mid-air in all frames:
keep him centred in each cell. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: at the contact frames he strikes empty space in front of him.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-6, mid-air volley smash driving the ball DOWN toward the ground in front:
1. Airborne, knees up, arms out.
2. Right leg cocking back high behind him, body turning.
3. Right leg swinging down and forward.
4. CONTACT: right boot striking downward in front of him at waist height, toes pointed, body over the strike,
   arms wide.
5. Follow-through: leg swept down past vertical.
6. Pulling the legs back under him for the landing.
FRAMES 7-12, flying diving header:
7. Airborne, body leaning forward, eyes fixed ahead.
8. Launching forward horizontally, arms swinging back.
9. Body stretched almost horizontal, head leading, neck tensed.
10. CONTACT: forehead striking forward, body fully horizontal like a torpedo, arms back along his sides, legs straight
    behind.
11. Follow-through, arms coming forward to break the fall.
12. Tucking his legs under him, coming upright for the landing.
```

---

## Prompt 11: getting hit (face, stomach, heavy stagger)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view. Same camera
distance and same size in every frame: when standing he is 80% of the cell height, feet on the same baseline. Each hit
comes from the RIGHT (in front of him). Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, and his proportions never change. No blood.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES 1-3, punched in the face:
1. Head snapping back, eyes shut, grimacing, arms flying out.
2. Peak of the recoil, leaning back.
3. Recovering forward toward the ready stance.
FRAMES 4-6, hit in the stomach:
4. Doubling over, both hands to the stomach, mouth open.
5. Most bent over, knees buckling.
6. Straightening, one arm over the stomach.
FRAMES 7-12, heavy hit stagger backward:
7. Big impact: whole body jolted back, arms thrown out, a foot leaving the ground.
8. Stumbling one step backward (to the left), arms flailing.
9. Second stumbling step, torso leaning back.
10. Catching his balance, knees bent, arms out.
11. Shaking it off, fists coming back up.
12. Back in the ready stance, breathing hard.
```

---

## Prompt 12: knocked down, lying on the ground

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never
cropped. Side view at eye level. Same camera distance and same body size as the other sheets (when standing he would
be 80% of the cell height), so the body lying flat is as long as he is tall. He was hit from the RIGHT, so he flies
to the LEFT and lands on his back with his HEAD ON THE LEFT and his FEET ON THE RIGHT. Consecutive frames are small,
even steps of one continuous motion like 24 fps animation, and his proportions never change. No blood.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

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

## Prompt 13: getting up (a footballer's kip-up)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never
cropped. Side view at eye level, he ends up facing RIGHT. Same camera distance and same body size as the other
sheets: standing he is 80% of the cell height, and lying flat his body is as long as he is tall. He starts lying on
his back with his HEAD ON THE LEFT and FEET ON THE RIGHT. All frames share the same ground baseline. Consecutive frames
are small, even steps of one continuous motion like 24 fps animation, and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: an athletic footballer bouncing back up after being knocked down.
1. Lying flat on his back, head on the left.
2. Opening his eyes, lifting his head.
3. Rolling his knees up to his chest, hands planting beside his head.
4. Rocking back onto his shoulders, legs pointing up.
5. Kicking his legs forward and down (kip-up), pushing off with his hands.
6. Body arching up off the ground, feet swinging under him.
7. Landing in a deep crouch on both feet.
8. Rising from the crouch, arms out for balance.
9. Almost standing, shaking his head.
10. Standing, rolling his shoulders.
11. Bouncing on his toes, fists coming up.
12. Back in the ready stance facing right.
```

---

## Prompt 14: goal celebration (victory)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
all frames on the same ground baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: an iconic goal celebration after beating the boss.
1. Ready stance, a grin spreading.
2. Arms rising, starting to run.
3. Running in celebration, arms out like wings.
4. Dropping to his knees for a knee slide, arms spread wide.
5. Sliding on his knees, back arched, arms wide, roaring with joy.
6. Still on his knees, both fists pumping up toward the sky.
7. Kneeling, pointing both index fingers up to the sky.
8. Getting up from his knees.
9. Standing, kissing the crest on his jersey.
10. Pointing at the crest with both hands, proud.
11. Arms raised high above his head, fists clenched, big smile.
12. Arms raised, cheering, holding the pose.
```

---

## Prompt 15: keepy-uppy juggling (idle trick)

```
Using the attached MANOJ master reference and face photo, keep his face, hair, build and kit exactly identical
(plain red football jersey with a small gold crest, red shorts, red knee-high socks, black boots with red stripes).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to boots in every frame, never
cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view. Same camera
distance and same size in every frame: when standing he is 80% of the cell height, feet on the same baseline.
Consecutive frames are small, even steps of one continuous motion like 24 fps animation, so they play back smoothly,
and his proportions never change.
ABSOLUTELY NO FOOTBALL OR ANY BALL in any frame: he mimes the juggling and the game adds the ball, so every touch hits
empty space at exactly the body part named.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges with NO white outline, halo or glow.

FRAMES: a relaxed, show-off keepy-uppy sequence, eyes always on the (invisible) ball in front of him, ending in a
neck catch.
1. Standing relaxed, right toes under the spot in front of his feet, about to flick up.
2. TOUCH: right foot flicking up from the ground in front of him (toe-lift).
3. Watching upward, arms out for balance.
4. TOUCH: right knee raised to waist height in front of him.
5. Knee lowering, eyes tracking up.
6. TOUCH: left knee raised to waist height in front of him.
7. Leaning back slightly, chin up, watching high.
8. TOUCH: forehead header straight up, neck tensed, knees bent.
9. Watching it drop, arms out.
10. TOUCH: right instep at shin height in front of him.
11. Leaning forward and bending down, back flat, arms spread (catching it on the back of his neck).
12. Holding the neck stall, bent forward, arms out wide, a cheeky grin.
```
