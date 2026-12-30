# Abhas HD sprite prompts (Nano Banana)

16 images in total: 1 master reference + 15 animation sheets of 12 frames each = **180 new frames**
(today Abhas has 38 frames: an 8-frame walk, 6-frame slashes and kicks, two-frame hurt, fall and get-up, no real
block, victory or taunt).

## How to run them

1. Open **one** Nano Banana chat and keep using it for all 16 prompts.
2. **Prompt 0:** attach `ref_face.jpg` (his face) and `ref_outfit.png` (his outfit and khukuri), then paste Prompt 0.
   Save the result as `abhas_00_master.png`. Regenerate until the face, beard, shirt print and khukuri are right,
   because every later sheet copies it.
3. **Prompts 1–15:** attach `abhas_00_master.png` + `ref_face.jpg` to **every** prompt, then paste it.
   Save each result as `abhas_01.png` … `abhas_15.png` (the sheet numbers below).
4. Choose the **largest size / 4K** and **4:3 landscape** if the app asks (the walk, sheet 02, is a wide 6x2 grid).
5. Regenerate a sheet if:
   - a frame touches or overlaps another frame;
   - feet, head or the blade are cut off;
   - the background isn't flat green, or there is a floor shadow;
   - he has a white outline or glow;
   - his face, hair, beard, shirt print or the khukuri changes between frames;
   - the khukuri is doubled, bent, missing, or in his left hand;
   - a leg looks doubled, blurred or broken;
   - he turns to face the camera (the get-up especially: those frames read as a freeze in the game).
6. **Check the walk (sheet 02) before sending it:** frame 1 has his near (left) leg IN FRONT, frame 7 has it BEHIND.
   Kiran's walk came back three times with the same leg leading in both rows.
7. Put the finished files in `C:\Users\logon\Downloads\Abhas\` and tell me.

## How the game will use them

| Sheet | Move | Frames |
|---|---|---|
| 01 | khukuri guard loop + block | guard (idle) frames 1-8 loop; block 9-12 |
| 02 | walk | walk loop (any direction) |
| 03 | slash 1 + slash 2 | punch 1 = frames 1-6 (IMPACT 4), punch 2 = frames 7-12 (IMPACT 10) |
| 04 | rising slash (slash 3) | punch 3 = frames 1-12 (IMPACT 6) |
| 05 | front snap kick | kick button = frames 1-12 (IMPACT 5) |
| 06 | great arc swing (combo finisher) | combo finisher = frames 1-12 (IMPACT 6-8, knocks enemies down) |
| 07 | side kick | kick button, second kick = frames 1-12 (IMPACT 5) |
| 08 | roundhouse kick to the head | kick button, third kick = frames 1-12 (IMPACT 6) |
| 09 | jump | jump arc (frames picked by vertical speed); landing 10-12 |
| 10 | flying side kick + aerial khukuri slash | jump kick = frames 1-6 (IMPACT 4), jump punch = frames 7-12 (IMPACT 10) |
| 11 | hurt | face hit 1-3, body hit 4-6, heavy hit 7-12 |
| 12 | knockdown | falling 1-9, lying 10-11 (groaning loop), KO 12 |
| 13 | get up | recovery 1-12 |
| 14 | victory (khukuri flip + the Bullet key) | boss victory 1-10 once, then 11-12 loop |
| 15 | taunt idle | idle trick after 2 s standing still, 1-12 |

The punch button is the khukuri: forehand slash → backhand slash → rising slash → the great arc swing, a big
half-circle swing over his head and down to the ground that knocks every enemy in its path to the floor. The kick button
cycles front kick → side kick → roundhouse on quick repeated presses. IMPACT frames are where the hit boxes switch on.

---

## Prompt 0: master reference (attach ref_face.jpg + ref_outfit.png)

```
Create a character reference sheet of one man, ABHAS, a khukuri-wielding street fighter for a realistic 2D beat
'em up video game.

CHARACTER (keep exactly): the man in the attached face photo — same face, same eyes, same short dark-brown hair swept
up at the front, same short chin beard (goatee) and thin moustache, light-brown skin, Nepali man in his mid twenties,
about 172 cm, slim athletic build. OUTFIT exactly like the attached outfit image: a white short-sleeved button-up
shirt with a navy-blue tropical leaf print (a relaxed "beach shirt"), worn untucked with the top button open; dark
navy slim trousers; plain black shoes. WEAPON: a traditional Nepali khukuri in his RIGHT hand, a heavy forward-curved
steel blade about 35 cm long with a dark wooden handle. No other weapons, no scabbard, no sunglasses, no jewelry, no
text.

LAYOUT: one 4:3 landscape image, highest resolution, 8 full-body views in a 4-column x 2-row grid, each view centred in
its own equal cell with empty space around it, nothing overlapping:
Row 1: (1) front view standing relaxed, khukuri held down by his side, (2) three-quarter front view facing right,
(3) full right-side profile facing right, (4) back view.
Row 2: (5) fighting stance facing right, three-quarter side view, left foot forward, knees soft, khukuri forward at
waist height, left hand up; (6) the same stance, slightly more side-on; (7) head and shoulders close-up, front, a
relaxed confident smile; (8) head and shoulders close-up, right profile.

STYLE: photorealistic, cinematic, sharp focus, soft key light from the upper left, same lighting in every view.
BACKGROUND: flat pure chroma-key green (#00FF00) everywhere, no gradient, no floor, no shadow on the ground, no text,
no labels, no grid lines. Clean crisp edges around the body, hair and blade with NO white outline, halo or glow.
```

---

## Prompt 1: khukuri guard loop + block

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES 1-8, a seamless fighting-stance loop: a low, ready knife-fighter's stance, left foot forward, knees soft,
the khukuri held in his right hand at waist height with the blade pointing forward and the curve down, left hand up
in front of his chest, a light rhythmic bounce.
1. Guard stance, weight balanced, blade forward.
2. Sinking slightly on the beat, knees softening.
3. Lowest point of the bounce, blade tip dipping a little.
4. Rising back up.
5. Highest point, a small shift of the blade, eyes sharp.
6. Settling back down.
7. A small turn of the wrist, the blade catching the light.
8. In-between that loops smoothly back into frame 1.
FRAMES 9-12, block:
9. Starting to block: right arm raising the khukuri, left forearm rising.
10. Full block: the khukuri held horizontally in front of his face with the flat of the blade out, left forearm
    braced behind it, chin tucked, knees bent.
11. Block absorbing a hit: pushed back a few centimetres, wincing, still covered.
12. Lowering the blade, back toward the guard of frame 1.
```

Save it as `abhas_01.png`.

---

## Prompt 2: walk (strict: the legs must swap)

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one wide landscape image at the highest resolution, exactly 12 frames in a
6-column x 2-row grid, read left to right, top row first. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the long stride). Full body head
to shoes in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up
three-quarter side view (chest turned slightly toward the viewer), so the viewer sees his LEFT side.
Same camera distance and same size in every frame: standing tall he is 80% of the cell height, shoes on the same
baseline. His proportions never change. He never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, held low and forward at waist height while he walks, always the same size and
shape. No other weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust or effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key light from the upper
left. Crisp clean edges around the body, hair and blade with NO white outline, halo or glow.

THE TWO LEGS (keep them distinct in every frame):
- NEAR LEG = his LEFT leg, closer to the camera, fully visible, lit by the key light.
- FAR LEG = his RIGHT leg, farther from the camera, partly hidden behind the near leg, in shadow.

MOVEMENT: a brisk, confident FORWARD WALK with LONG STRIDES, like walking fast toward an opponent, blade ready.
THIS IS NOT A FIGHTING STANCE AND NOT A SHUFFLE OR STEP-DRAG: the legs swing past each other like a normal fast walk.
At the widest stride (frames 1 and 7) the distance from the front heel to the back toes is about 70% of his height.
His shirt sways slightly; his upper body bobs a little. Both legs always look correct and solid (exactly two legs,
no blur, no doubled limb).

TOP ROW, frames 1-6: the FAR (right) leg swings forward.
1. WIDEST STRIDE: NEAR leg far in FRONT, heel touching down, toes up; FAR leg far BEHIND on its toes.
2. Near foot flat under the front of his body; far heel lifting high behind him.
3. FAR foot LIFTED off the ground, knee bent, swinging forward; near leg straight under his hips; body lowest.
4. PASSING POSE: far knee level with the near knee, far foot in the air beside the near ankle.
5. Far foot in the air AHEAD of the near leg, far knee rising; near leg pushing off, its heel lifting.
6. Far foot reaching forward just above the ground; near leg far behind on its toes.

BOTTOM ROW, frames 7-12: the NEAR (left) leg swings forward. The legs have SWAPPED: these frames are NOT copies of
the top row.
7. WIDEST STRIDE: FAR leg far in FRONT, heel touching down; NEAR leg far BEHIND on its toes.
8. Far foot flat; near heel lifting high behind him.
9. NEAR foot LIFTED off the ground, knee bent, swinging forward; far leg straight under his hips; body lowest.
10. PASSING POSE: near knee level with the far knee, near foot in the air beside the far ankle.
11. Near foot in the air AHEAD of the far leg; far leg pushing off, its heel lifting.
12. Near foot reaching forward just above the ground, flowing back into frame 1.

In frames 1-2 the lit near leg is IN FRONT; in frames 7-8 the lit near leg is BEHIND.
```

Checks before you send it:
1. **The legs swap.** Frame 1: the near (lit) leg is in front. Frame 7: it is behind. If it's in front in both, or
   behind in both, generate again.
2. **No repeats.** None of frames 7-12 looks the same as the frame six places before it.
3. **Long strides.** In frames 1 and 7 the feet are far apart.
4. **Feet off the ground.** In frames 3-5 and 9-11 one foot is clearly in the air.

Save it as `abhas_02.png`.

---

## Prompt 3: slash 1 + slash 2

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the extended arm and blade). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES 1-6, quick forehand slash (diagonal, high to low):
1. Guard stance.
2. Right arm cocking the khukuri up beside his right ear, blade pointing back, small step forward.
3. Blade starting to come down and forward, shoulder turning.
4. IMPACT: arm extended forward at chest height, blade cutting diagonally across in front of him, edge leading,
   left hand guarding his chest.
5. Blade finishing low across his body.
6. Back in the guard.
FRAMES 7-12, backhand slash (horizontal, left to right):
7. Guard, the blade drawn back across his body to his left hip, palm down.
8. Hips and shoulders starting to unwind, right elbow leading.
9. Blade sweeping forward at chest height.
10. IMPACT: right arm fully extended forward to his right at chest height, blade horizontal, edge facing forward,
    full hip rotation, back heel lifted.
11. Blade returning halfway.
12. Back in the guard.
```

Save it as `abhas_03.png`.

---

## Prompt 4: rising slash (slash 3)

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the raised blade). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: the third hit of the combo, a fast rising slash: the khukuri sweeps up from low behind him to high in
front, like an uppercut with the blade.
1. Guard stance.
2. Small step forward with the left foot, dropping his level, blade lowering beside his right knee.
3. Blade low and slightly behind his right hip, knees bent, coiled.
4. Driving up off the back foot, blade starting to rise in front of his thigh.
5. Blade rising past his waist, edge up, arm swinging forward.
6. IMPACT: blade cutting upward in front of him at chest-to-chin height, right arm extended forward and up, body
   rising onto the ball of the back foot, left hand guarding.
7. Follow-through, blade above head height in front of him.
8. Bringing the blade back down, body settling.
9. Stepping back.
10. Blade returning to waist height.
11. Almost in the guard.
12. Back in the guard stance of frame 1.
```

Save it as `abhas_04.png`.

---

## Prompt 5: front snap kick

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the extended leg). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: a fast front snap kick with the right foot to the stomach, the khukuri kept up in his right hand.
1. Guard stance.
2. Weight shifting onto the left leg.
3. Right knee chambering up high in front of his chest, blade held back and up.
4. Lower leg starting to snap forward.
5. IMPACT: right leg fully extended straight forward at stomach height, toes pulled back, hitting with the ball of
   the foot, body upright, blade held ready beside his head.
6. Holding the extension.
7. Snapping the knee back to the chamber.
8. Right foot lowering.
9. Foot landing.
10. Weight settling.
11. Blade coming back to waist height.
12. Back in the guard stance of frame 1.
```

Save it as `abhas_05.png`.

---

## Prompt 6: great arc swing (combo finisher, knocks down)

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room above his head and in front of him for the big arc of the blade). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: the combo finisher, a huge two-handed ARC SWING that knocks enemies to the ground: the khukuri travels
in one big half-circle from low behind his back, up over his head, and all the way down in front of him to the
ground, his whole body throwing its weight into it. It is the heaviest, slowest, most powerful move he has.
1. Guard stance.
2. Left hand joining the right on the handle, stepping back with the right foot, sinking his weight.
3. Wind-up: both hands drawing the khukuri down and back behind his right hip, body twisting away, knees deeply
   bent, eyes on the target.
4. Blade swinging up behind him, arms rising, body uncoiling.
5. Blade high above and slightly behind his head, arms fully raised, chest open, up on the ball of the back foot
   (the top of the arc).
6. IMPACT: the blade sweeping forward over the top of the arc and down in front of him at head-to-chest height,
   arms extended forward, body leaning hard into the swing, left foot stamping forward, fierce shout.
7. IMPACT continues: the blade driving down through the arc in front of him to knee height, back bent forward.
8. End of the arc: blade almost touching the ground in front of his left foot, deep lunge, both arms extended down.
9. Holding the finish for a beat, breathing out, the blade low.
10. Pulling the blade back up, left hand letting go.
11. Stepping back, blade coming to waist height.
12. Back in the guard stance of frame 1.
```

Save it as `abhas_06.png`.

---

## Prompt 7: side kick

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the extended leg). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: a powerful side kick with the right leg at chest height, body turned sideways, the khukuri held back
in his right hand.
1. Guard stance.
2. Stepping up with the back foot, turning his hips side-on.
3. Right knee chambering across his body, foot cocked.
4. Leaning back, leg starting to extend.
5. IMPACT: right leg fully extended straight forward at chest height, heel and outside edge of the foot leading,
   body leaning back in a straight line, blade held back behind him.
6. Holding the extension.
7. Re-chambering the knee.
8. Lowering the foot.
9. Foot landing.
10. Turning back to the front.
11. Blade coming up to waist height.
12. Back in the guard stance of frame 1.
```

Save it as `abhas_07.png`.

---

## Prompt 8: roundhouse kick to the head

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the high extended leg). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: a high roundhouse kick with the right leg to head height, the khukuri held up in his right hand.
1. Guard stance.
2. Small step out with the left foot, toes turning out.
3. Hips starting to turn over, right knee rising to the side.
4. Right knee high, leg swinging around.
5. Leg almost extended, shin turning over.
6. IMPACT: right leg fully extended at head height, top of the foot leading, body leaning back to counterbalance,
   blade held out to the side for balance.
7. Leg continuing past.
8. Leg dropping, knee bending.
9. Right foot landing.
10. Turning back to the front.
11. Blade back at waist height.
12. Back in the guard stance of frame 1.
```

Save it as `abhas_08.png`.

---

## Prompt 9: jump

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: a powerful athletic jump straight up and back down, seen from the side (he travels upward, not forward),
the khukuri held ready in his right hand the whole time.
1. Guard stance.
2. Crouching to jump, knees deeply bent, arms swinging back.
3. Exploding upward, legs extending, arms swinging up (feet just leaving the ground).
4. Rising, knees starting to tuck, blade held up in front of him.
5. Rising higher, knees tucked.
6. Apex: knees tucked high, blade up, floating.
7. Starting to fall, legs beginning to extend.
8. Falling, legs extending down.
9. Legs reaching down for the ground, left arm out for balance.
10. Landing: feet touching down, knees bending to absorb it.
11. Deep landing crouch.
12. Rising out of the crouch into the guard.
Keep his size identical in all frames; draw him at different heights in the cell as he rises and falls, never
cropped.
```

Save it as `abhas_09.png`.

---

## Prompt 10: flying side kick + aerial khukuri slash

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell (leave room for the extended leg and blade). Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

All 12 frames are in the air (no ground under him), drawn at the same size.
FRAMES 1-6, flying side kick:
1. Airborne, right knee chambered across his body, blade held back.
2. Leaning back, leg starting to extend.
3. Leg extending, body turning side-on.
4. IMPACT: right leg fully extended forward at chest height, heel leading, body leaning back in a straight line,
   left leg tucked under him, blade held back behind him.
5. Leg holding, body starting to drop.
6. Legs coming down under him, getting ready to land.
FRAMES 7-12, aerial khukuri slash:
7. Airborne, the khukuri raised high over his head, knees tucked.
8. Body arching back, blade at its highest.
9. Blade swinging down and forward.
10. IMPACT: right arm extended forward and down at chest height, blade cutting diagonally down in front of him,
    knees tucked, fierce expression.
11. Blade finishing low, legs coming down.
12. Legs under him, getting ready to land.
```

Save it as `abhas_10.png`.

---

## Prompt 11: hurt

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES 1-3, hit in the face:
1. Head snapping back, eyes squeezed shut, guard broken, blade still gripped.
2. Staggering back one step, wincing.
3. Recovering his guard.
FRAMES 4-6, hit in the stomach:
4. Doubling over, left arm clutching his stomach, mouth open in pain, blade hanging low.
5. Still bent over, stepping back.
6. Straightening up, guard rising.
FRAMES 7-12, a heavy hit that almost knocks him down:
7. Whole body thrown back, arms flung out, feet leaving the ground slightly.
8. Stumbling back, off balance, arms windmilling, still holding the khukuri.
9. Back foot catching him, knees buckling.
10. Shaking his head, wobbling.
11. Getting his balance back, blade rising.
12. Back in a tired guard.
```

Save it as `abhas_11.png`.

---

## Prompt 12: knockdown

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: knocked down by a big hit coming from the right, he flies back to the LEFT and lands on his back. He keeps
hold of the khukuri the whole time.
Keep his size identical in every frame, even lying down; the lying frames are wide, so leave room in their cells.
1. Hit hard: head snapping back, body arching, arms flung forward.
2. Feet leaving the ground, flying backward.
3. Airborne, body tilting back, nearly horizontal.
4. Falling, back toward the ground.
5. Back hitting the ground, legs still in the air.
6. Small bounce on impact, arms flopping.
7. Sliding along the ground, legs coming down.
8. Coming to rest, flat on his back.
9. Lying flat, dazed, the khukuri on the ground beside his right hand, still in his grip.
10. Lying on his back, groaning, one knee bent, left hand on his ribs.
11. Same as frame 10 but rolling his head the other way, the other knee bent (loops with 10).
12. Knocked out: flat on his back, completely still, arms out, eyes closed.
```

Save it as `abhas_12.png`.

---

## Prompt 13: get up

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: getting back up after a knockdown (he lies with his head to the LEFT and feet to the right, as at the end
of a knockdown), quick and athletic like a fighter. SIDE VIEW IN EVERY FRAME: he never turns toward the camera,
never stands square to the viewer, never pauses standing still; he rises straight into his fighting stance.
1. Lying on his back.
2. Rolling onto his side, pushing up with his left arm.
3. Up on one elbow, knees bending.
4. Sitting up, left hand on the ground, blade held up.
5. Getting onto one knee.
6. One knee down, the other foot planted, left hand on the knee.
7. Pushing up off the knee.
8. Rising, half standing, already facing right.
9. Almost upright, knees still bent, blade coming up.
10. Standing into the stance, left foot forward.
11. Settling into the guard, blade forward.
12. In the guard stance of frame 1 (same as sheet 01, frame 1).
```

Save it as `abhas_13.png`.

---

## Prompt 14: victory

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: after beating the boss, a cool, cocky victory (he is a laid-back guy in a beach shirt who just got his
stolen Royal Enfield Bullet back).
1. Guard stance, breathing hard.
2. Straightening up, a smile spreading.
3. Flipping the khukuri in the air beside him (blade spinning above his right hand).
4. Catching it by the handle, blade pointing up.
5. Raising the khukuri high above his head in triumph.
6. Lowering it, wiping the flat of the blade on his trouser leg.
7. Holding the khukuri down by his side, pulling a motorbike key on a ring from his left trouser pocket.
8. Holding the key up at shoulder height, grinning at it.
9. Twirling the key ring around his left index finger.
10. Tossing the key up and catching it.
11. Standing tall and relaxed, khukuri resting on his right shoulder, key in his left fist, confident grin.
12. Same as frame 11 with his chin a little higher and the grin wider (loops with 11).
```

Save it as `abhas_14.png`.

---

## Prompt 15: taunt idle

```
Using the attached ABHAS master reference and face photo, keep his face, hair, beard, build, outfit and khukuri
exactly identical (white short-sleeved button-up shirt with a navy-blue tropical leaf print, worn untucked; dark navy
slim trousers; black shoes; one khukuri in his RIGHT hand).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him or the blade crosses into another cell. Full body head to shoes in every
frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest
turned slightly toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the
cell height, feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps
animation, so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change. He
never turns to face the camera.
The KHUKURI: a traditional Nepali khukuri, a heavy forward-curved steel blade about 35 cm long with a dark wooden
handle, always in his RIGHT hand, always the same size and shape, never doubled, never bent, never melting into his
arm. No other weapons, no scabbard, no props, no other people, no blood.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
speed lines, no slash trails, no sparks or impact effects, no text, numbers, borders or grid lines. Photorealistic,
sharp focus, soft key light from the upper left. Crisp clean edges around the body, hair and blade with NO white
outline, halo or glow.

FRAMES: a cocky idle taunt he does while waiting for opponents, eyes on the viewer's right.
1. Guard stance.
2. Straightening up, rolling his neck.
3. Spinning the khukuri once around his right hand by the handle (blade mid-spin).
4. Catching it, blade forward.
5. Raising the flat of the blade to his face and checking his hair in its reflection.
6. Running his left hand through his hair, smirking.
7. Brushing a speck of dust off his shirt collar with two fingers.
8. Pointing the khukuri's tip toward the viewer's right.
9. Extending his left hand forward, palm up.
10. Beckoning with his fingers: "come on".
11. Still beckoning, a confident grin.
12. Back into the guard stance of frame 1.
```

Save it as `abhas_15.png`.

---
