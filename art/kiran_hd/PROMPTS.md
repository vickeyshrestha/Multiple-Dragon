# Kiran HD sprite prompts (Nano Banana)

16 images in total: 1 master reference + 15 animation sheets of 12 frames each = **180 new frames**
(today Kiran has 30 frames + an 8-frame walk; the walk shows an artifact in front of his leg, his hurt, block and
knockdown reuse other frames, and he has no get-up, victory or taunt).

## How to run them

1. Open **one** Nano Banana chat and keep using it for all 16 prompts.
2. **Prompt 0:** attach `ref_face.jpg` (his face) and `ref_outfit.png` (his outfit), then paste Prompt 0.
   Save the result as `kiran_00_master.png`. Regenerate until the face, beard and outfit are right, because every
   later sheet copies it.
3. **Prompts 1–15:** attach `kiran_00_master.png` + `ref_face.jpg` to **every** prompt, then paste it.
   Save each result as `kiran_01.png` … `kiran_15.png` (the sheet numbers below).
4. Choose the **largest size / 4K** and **4:3 landscape** if the app asks.
5. Regenerate a sheet if:
   - a frame touches or overlaps another frame;
   - feet or head are cut off;
   - the background isn't flat green, or there is a floor shadow;
   - he has a white outline or glow;
   - his face, hair, beard or outfit changes between frames;
   - a leg looks doubled, blurred or broken (watch the walk sheet especially);
   - he wears gloves or hand wraps.
6. Put the finished files in `C:\Users\logon\Downloads\Kiran\` and tell me.

## How the game will use them

| Sheet | Move | Frames |
|---|---|---|
| 01 | Muay Thai guard loop + block | guard (idle) frames 1-8 loop; block 9-12 |
| 02 | stalking walk | walk loop (any direction) |
| 03 | jab and cross | punch 1 = frames 1-6 (IMPACT 4), punch 2 = frames 7-12 (IMPACT 10) |
| 04 | rising elbow (punch 3) | punch 3 = frames 1-12 (IMPACT 6) |
| 05 | roundhouse body kick | kick button = frames 1-12 (IMPACT 6) |
| 06 | clinch and knee strike (combo finisher) | combo kick = frames 1-12 (IMPACT 6 and 9) |
| 07 | teep push kick | kick button, alternate kick = frames 1-12 (IMPACT 5) |
| 08 | switch high kick to the head | kick button, third kick = frames 1-12 (IMPACT 6) |
| 09 | jump | jump arc (frames picked by vertical speed); landing 10-12 |
| 10 | flying knee + superman punch | jump kick = frames 1-6 (IMPACT 4), jump punch = frames 7-12 (IMPACT 10) |
| 11 | hurt | face hit 1-3, body hit 4-6, heavy hit 7-12 |
| 12 | knockdown | falling 1-9, lying 10-11 (groaning loop), KO 12 |
| 13 | get up | recovery 1-12 |
| 14 | Wai Kru victory | boss victory 1-10 once, then 11-12 loop |
| 15 | taunt idle | idle trick after standing still, 1-12 |

The kick button cycles teep → roundhouse → switch head kick on quick repeated presses; the punch combo is
jab → cross → rising elbow → clinch knees. IMPACT frames are where the hit boxes switch on.

---

## Prompt 0: master reference (attach ref_face.jpg + ref_outfit.png)

```
Create a character reference sheet of one man, KIRAN, a Muay Thai street fighter for a realistic 2D beat 'em up
video game.

CHARACTER (keep exactly): the man in the attached face photo — same face, same eyes, same thick wavy black hair
(short at the sides, fuller on top), same full trimmed black beard and moustache, light-brown skin, Nepali man in his
late twenties, about 175 cm, lean and wiry athletic Muay Thai build with defined arms and shoulders. OUTFIT exactly
like the attached outfit image: plain charcoal-grey sleeveless tank top (no logo), navy-blue track pants with a thin
white stripe down the outside of each leg, navy-blue running shoes with white soles. Bare hands: no gloves, no hand
wraps, no headband, no mongkol, no jewelry, no text.

LAYOUT: one 4:3 landscape image, highest resolution, 8 full-body views in a 4-column x 2-row grid, each view centred in
its own equal cell with empty space around it, nothing overlapping:
Row 1: (1) front view standing relaxed, (2) three-quarter front view facing right, (3) full right-side profile facing
right, (4) back view.
Row 2: (5) Muay Thai guard facing right, three-quarter side view, standing tall, hands high at forehead height, elbows
tucked, lead heel lifted; (6) the same guard, slightly more side-on; (7) head and shoulders close-up, front, a slight
confident smile; (8) head and shoulders close-up, right profile.

STYLE: photorealistic, cinematic, sharp focus, soft key light from the upper left, same lighting in every view.
BACKGROUND: flat pure chroma-key green (#00FF00) everywhere, no gradient, no floor, no shadow on the ground, no text,
no labels, no grid lines. Clean crisp edges around the body and hair with NO white outline, halo or glow.
```

---

## Rules (already included in every prompt below)

Each prompt below includes the full rules, so every prompt can be pasted on its own.

---

## Prompt 1: Muay Thai guard loop + block

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES 1-8, a seamless Muay Thai guard loop: the classic tall Thai stance, weight mostly on the back leg, lead
(left) foot light on its toes, hands up high at forehead height with elbows tucked, chin down, a slow rhythmic sway
up and down on the beat as Thai fighters do.
1. Guard stance, standing tall, lead heel lifted.
2. Sinking slightly on the beat, knees softening.
3. Lowest point of the bounce, shoulders rolling forward a little.
4. Rising back up.
5. Highest point, lead knee lifting a few centimetres (checking the distance).
6. Lead foot touching back down.
7. Settling, small shoulder roll.
8. In-between that loops smoothly back into frame 1.
FRAMES 9-12, block:
9. Starting to block: hands rising, elbows coming together.
10. Full long guard: both forearms vertical in front of his face, elbows together covering the body, lead knee
    raised in a shin check, chin tucked.
11. Block absorbing a hit: pushed back a few centimetres, wincing, still covered.
12. Arms lowering, foot coming down, back toward the guard of frame 1.
```

---

## Prompt 2: stalking walk

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: one complete, seamless cycle of a Muay Thai fighter walking forward (to the right) in his guard,
stalking an opponent: hands stay up, upright posture, smooth gliding steps, natural hip and shoulder movement, no
bouncing. Both legs always look correct and solid (no extra limb or blurred leg).
1. Contact: left (lead) foot reaching forward, heel touching down, right foot behind.
2. Weight moving onto the left foot.
3. Down position: left leg taking the weight, body lowest.
4. Passing: right leg swinging past the left.
5. Up position: body highest, right leg swinging forward.
6. Right foot reaching forward.
7. Contact: right foot heel touching down, left foot behind.
8. Weight moving onto the right foot.
9. Down position: body lowest.
10. Passing: left leg swinging past.
11. Up position: body highest.
12. Left leg reaching forward, flowing seamlessly back into frame 1.
```

---

## Prompt 2b: walk REDO (the first walk sheet kept both feet planted: use this one instead)

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. His proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: a real WALK CYCLE, two full steps, walking forward to the right with his fists up in a loose guard.
THIS IS NOT A STANCE: THE LEGS MUST VISIBLY WALK. Every frame shows a different leg position; a foot is lifted off the
ground in half of the frames; the feet swap front and back halfway through. The upper body stays in the guard, only
bobbing slightly. Both legs always look correct and solid (exactly two legs, no blur, no doubled limb).
1. LONG STRIDE: left foot far in front, heel just touching down, toes up; right foot far behind on its toes.
2. Left foot flat; right heel lifting high off the ground behind him.
3. Right foot LIFTED off the ground, knee bent, swinging forward; body lowest.
4. Right knee forward next to the left knee, right foot in the air under his hips (passing pose).
5. Right foot in the air, swinging out in front of him; body highest, standing tall on the left leg.
6. Right foot reaching forward, just above the ground.
7. LONG STRIDE, mirror of frame 1: right foot far in front, heel just touching down; left foot far behind on its toes.
8. Right foot flat; left heel lifting high off the ground behind him.
9. Left foot LIFTED off the ground, knee bent, swinging forward; body lowest.
10. Left knee forward next to the right knee, left foot in the air under his hips (passing pose).
11. Left foot in the air, swinging out in front; body highest.
12. Left foot reaching forward, just above the ground, flowing back into frame 1.
```

Save it as `kiran_02.png` again (replacing the old one) and tell me.

---

## Prompt 2c: walk, STRICT version (2b came back as a short shuffle: frames 7-12 were copies of 1-6 and the same leg always led)

Before you use it, check the result against the list under the prompt. If any check fails, generate it again.

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one wide landscape image at the highest resolution, exactly 12 frames in a
6-column x 2-row grid, read left to right, top row first. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the long stride). Full body head
to shoes in every frame, never cropped. Side view at eye level, he faces RIGHT in the classic beat 'em up
three-quarter side view (chest turned slightly toward the viewer), so the viewer sees his LEFT side.
Same camera distance and same size in every frame: standing tall he is 80% of the cell height, shoes on the same
baseline. His proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

THE TWO LEGS (keep them distinct in every frame):
- NEAR LEG = his LEFT leg, closer to the camera, fully visible, the white side stripe clearly showing.
- FAR LEG = his RIGHT leg, farther from the camera, partly hidden behind the near leg, slightly darker, stripe hidden.

MOVEMENT: a brisk, purposeful FORWARD WALK with LONG STRIDES, like walking fast toward an opponent, fists up in a
loose guard at his chin. THIS IS NOT A FIGHTING STANCE AND NOT A SHUFFLE OR STEP-DRAG: the legs swing past each other
like a normal fast walk. At the widest stride (frames 1 and 7) the distance from the front heel to the back toes
is about 70% of his height. The upper body stays in the guard, leaning slightly forward and bobbing a little.
Both legs always look correct and solid (exactly two legs, no blur, no doubled limb).

TOP ROW, frames 1-6: the FAR (right) leg swings forward.
1. WIDEST STRIDE: NEAR leg far in FRONT, heel touching down, toes up; FAR leg far BEHIND on its toes.
2. Near foot flat under the front of his body; far heel lifting high behind him.
3. FAR foot LIFTED off the ground, knee bent, swinging forward; near leg straight under his hips; body lowest.
4. PASSING POSE: far knee level with the near knee, far foot in the air beside the near ankle.
5. Far foot in the air AHEAD of the near leg, far knee rising; near leg pushing off, its heel lifting.
6. Far foot reaching forward just above the ground; near leg far behind on its toes.

BOTTOM ROW, frames 7-12: the NEAR (left) leg swings forward. The legs have SWAPPED: these frames are NOT copies of
the top row.
7. WIDEST STRIDE: FAR leg far in FRONT, heel touching down; NEAR leg (with the white stripe) far BEHIND on its toes.
8. Far foot flat; near heel lifting high behind him.
9. NEAR foot LIFTED off the ground, knee bent, swinging forward; far leg straight under his hips; body lowest.
10. PASSING POSE: near knee level with the far knee, near foot in the air beside the far ankle.
11. Near foot in the air AHEAD of the far leg; far leg pushing off, its heel lifting.
12. Near foot reaching forward just above the ground, flowing back into frame 1.

In frames 1-2 the white-striped near leg is IN FRONT; in frames 7-8 the white-striped near leg is BEHIND.
```

Checks before you send it to me:
1. **The legs swap.** Frame 1: the leg with the white stripe is in front. Frame 7: the striped leg is behind. If the striped leg is behind in both, it's the old mistake, so generate again.
2. **No repeats.** None of frames 7-12 looks the same as the frame six places before it.
3. **Long strides.** In frames 1 and 7 the feet are far apart: front heel to back toes is about two-thirds of his height.
4. **Feet off the ground.** In frames 3-5 and 9-11 one foot is clearly in the air.

Save it as `kiran_02.png` again (replacing the old one) and tell me. A 4x3 grid also works if that's what comes out.

---

## Prompt 3: jab and cross

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the extended arm). Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES 1-6, quick lead jab (Muay Thai style, tall and sharp):
1. Guard stance.
2. Small step in, left shoulder turning, left fist leaving his face.
3. Left arm half extended.
4. IMPACT: left arm fully straight at chin height, right fist guarding his cheek.
5. Left fist snapping back halfway.
6. Back in the guard.
FRAMES 7-12, powerful rear cross:
7. Guard, weight loading onto the back foot.
8. Hips and right shoulder starting to rotate, right heel lifting.
9. Right fist driving forward, left fist pulled back to the face.
10. IMPACT: right arm fully straight at chin height, full hip rotation, back heel off the ground, chin behind the
    shoulder.
11. Right fist returning halfway.
12. Back in the guard.
```

---

## Prompt 4: rising elbow (punch 3)

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: the third hit of the combo, a vicious Muay Thai rising elbow (sok ngat) that snaps the opponent's chin up.
1. Guard stance.
2. Small step forward with the left foot, dropping his level slightly.
3. Right elbow cocking low, shoulder loading, eyes on the target.
4. Driving up off the back foot, right elbow starting to rise.
5. Right elbow rising past chest height, forearm vertical, fist beside his ear.
6. IMPACT: right elbow at the top of the arc in front of him at chin height, whole body extended up behind it,
   back heel lifted, left hand guarding.
7. Follow-through, elbow passing above his head.
8. Arm coming down, body settling.
9. Stepping back.
10. Hands returning to the guard.
11. Almost in the guard.
12. Back in the guard stance of frame 1.
```

---

## Prompt 5: roundhouse body kick

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the swinging leg). Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: the signature Muay Thai roundhouse kick with the right shin to the body, full hip turn, swung like a
baseball bat.
1. Guard stance.
2. Small step out with the left foot, angling the left toes outward.
3. Right leg lifting off the ground, hips starting to turn, right arm beginning to swing down.
4. Hips turning over, right knee rising, body leaning back, left heel pivoting.
5. Right leg whipping around with a straight leg, right arm swinging down past the hip for power.
6. IMPACT: right SHIN fully extended horizontally at the opponent's rib height in front of him, hips fully turned
   over, standing on the ball of the left foot, left hand guarding his face.
7. Leg continuing through, body still turned.
8. Leg swinging back, knee bending.
9. Right foot returning toward the ground.
10. Right foot landing back in its place.
11. Hands back up, settling.
12. Back in the guard stance of frame 1.
```

---

## Prompt 6: clinch and knee strike (combo finisher)

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: the combo finisher, a Thai clinch with two brutal knee strikes. He grabs an invisible opponent's head in
front of him (his hands clasped behind the opponent's neck, in empty space) and drives his knees up.
1. Guard stance.
2. Stepping in, both hands reaching forward at head height.
3. Hands clasping behind the (invisible) opponent's neck, elbows squeezing together, pulling down.
4. Pulling the head down, right knee chambering back, standing tall on the left foot.
5. Right knee driving forward and up, hips thrusting.
6. IMPACT: right knee at chest height straight in front of him, hips fully forward, pulling down hard with both
   hands, up on the ball of the left foot.
7. Right foot coming back down, still holding the clinch.
8. Second knee loading, hips pulling back.
9. IMPACT: second right knee driven even higher, to face height, body arched, fierce expression.
10. Releasing the clinch, pushing away with both hands.
11. Stepping back, hands coming to the guard.
12. Back in the guard stance of frame 1.
```

---

## Prompt 7: teep push kick

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the extended leg). Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: a Muay Thai teep, a straight front push kick with the ball of the right foot to the stomach that drives
the opponent back.
1. Guard stance.
2. Shifting weight onto the left leg.
3. Right knee chambering up high in front of his chest, hands up.
4. Hips beginning to push forward, foot starting to extend.
5. IMPACT: right leg fully extended straight forward at stomach height, sole and ball of the foot pushing, hips
   thrust forward, body leaning back, left hand forward for balance.
6. Holding the push, maximum extension.
7. Knee re-chambering.
8. Right foot lowering.
9. Foot landing.
10. Weight settling.
11. Hands back up.
12. Back in the guard stance of frame 1.
```

---

## Prompt 8: switch high kick to the head

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell (leave room for the high leg). Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: a spectacular Muay Thai switch kick to the head with the LEFT leg: a quick foot switch, then a high
roundhouse that knocks the opponent down.
1. Guard stance.
2. Quick switch step: left foot sliding back, right foot sliding forward, feet swapping.
3. Feet swapped, left hip loading.
4. Left leg lifting, hips turning hard, body leaning back.
5. Left leg whipping up and around, straight, rising past shoulder height.
6. IMPACT: left shin and instep at the opponent's head height in front of him, hips turned over completely, up on
   the ball of the right foot, right hand guarding his face.
7. Leg continuing through.
8. Leg swinging down, knee bending, body turning back.
9. Left foot returning toward the ground.
10. Feet back in his normal stance.
11. Hands back up.
12. Back in the guard stance of frame 1.
```

---

## Prompt 9: jump

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: a powerful athletic jump straight up and back down, seen from the side (he travels upward, not forward).
1. Guard stance.
2. Crouching to jump, knees deeply bent, arms swinging back.
3. Exploding upward, legs extending, arms swinging up (feet just leaving the ground).
4. Rising, knees starting to tuck, hands up in front of his face.
5. Rising higher, knees tucked.
6. Apex: knees tucked high, guard up, floating.
7. Starting to fall, legs beginning to extend.
8. Falling, legs extending down.
9. Legs reaching down for the ground, arms out for balance.
10. Landing: feet touching down, knees bending to absorb it.
11. Deep landing crouch.
12. Rising out of the crouch into the guard.
Keep his size identical in all frames; draw him at different heights in the cell as he rises and falls, never
cropped.
```

---

## Prompt 10: flying knee + superman punch

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

All 12 frames are in the air (no ground under him), drawn at the same size.
FRAMES 1-6, the iconic Muay Thai flying knee (khao loi):
1. Airborne, right knee chambered back, arms reaching forward.
2. Driving the right knee forward, both hands reaching out as if grabbing a head.
3. Right knee rising fast, body arching back.
4. IMPACT: right knee shot straight forward at chest height, hips thrust forward, both hands pulling down in front
   of him, fierce expression, left leg trailing below.
5. Knee holding, body starting to drop.
6. Legs coming down under him, getting ready to land.
FRAMES 7-12, superman punch (jumping cross):
7. Airborne, right fist cocked by his ear, left leg kicking back.
8. Body stretching forward, right shoulder driving.
9. Right fist shooting forward, left leg extended behind for momentum.
10. IMPACT: right arm fully straight forward at head height, body horizontal-ish and stretched like a superhero in
    flight, left hand guarding.
11. Fist retracting, legs coming down.
12. Legs under him, getting ready to land.
```

---

## Prompt 11: hurt

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES 1-3, hit in the face:
1. Head snapping back, eyes squeezed shut, guard broken.
2. Staggering back one step, wincing.
3. Recovering his guard.
FRAMES 4-6, hit in the stomach:
4. Doubling over, both arms clutching his stomach, mouth open in pain.
5. Still bent over, stepping back.
6. Straightening up, guard rising.
FRAMES 7-12, a heavy hit that almost knocks him down:
7. Whole body thrown back, arms flung out, feet leaving the ground slightly.
8. Stumbling back, off balance, arms windmilling.
9. Back foot catching him, knees buckling.
10. Shaking his head, wobbling.
11. Getting his balance back, hands rising.
12. Back in a tired guard.
```

---

## Prompt 12: knockdown

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: knocked down by a big hit coming from the right, he flies back to the LEFT and lands on his back.
Keep his size identical in every frame, even lying down; the lying frames are wide, so leave room in their cells.
1. Hit hard: head snapping back, body arching, arms flung forward.
2. Feet leaving the ground, flying backward.
3. Airborne, body tilting back, nearly horizontal.
4. Falling, back toward the ground.
5. Back hitting the ground, legs still in the air.
6. Small bounce on impact, arms flopping.
7. Sliding along the ground, legs coming down.
8. Coming to rest, flat on his back.
9. Lying flat, dazed.
10. Lying on his back, groaning, one knee bent, one hand on his ribs.
11. Same as frame 10 but rolling his head the other way, the other knee bent (loops with 10).
12. Knocked out: flat on his back, completely still, arms out, eyes closed.
```

---

## Prompt 13: get up

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. His whole body is visible in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly, and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: getting back up after a knockdown (he lies with his head to the LEFT and feet to the right, as at the end
of a knockdown), quick and athletic like a fighter.
1. Lying on his back.
2. Rolling onto his side, pushing up with one arm.
3. Up on one elbow, knees bending.
4. Sitting up, one hand on the ground.
5. Getting onto one knee.
6. One knee down, the other foot planted, hand on the knee.
7. Pushing up off the knee.
8. Rising, half standing.
9. Standing, shaking his head.
10. Rolling his neck, hands rising.
11. Hands up, almost in the guard.
12. Back in the guard stance of frame 1.
```

---

## Prompt 14: Wai Kru victory

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: after beating the boss, a proud Muay Thai victory, part of the traditional Wai Kru Ram Muay ritual.
1. Guard stance, breathing hard.
2. Lowering his hands, a smile spreading.
3. Raising his right fist high in triumph.
4. Both fists raised high above his head.
5. Bringing his palms together in front of his chest (the Thai wai greeting).
6. Bowing deeply with palms together in the wai.
7. Rising from the bow, palms still together.
8. Opening his arms wide, stepping into a Ram Muay pose, one knee lifted, arms spread like wings.
9. Holding the Ram Muay pose, proud expression.
10. Stepping down, fists clenched in front of his chest.
11. Standing tall, right fist raised in victory, left hand on his heart, smiling.
12. Same as frame 11 with the fist pumping slightly higher (loops with 11).
```

---

## Prompt 15: taunt idle

```
Using the attached KIRAN master reference and face photo, keep his face, hair, beard, build and outfit exactly
identical (charcoal-grey sleeveless tank top, navy track pants with a white side stripe, navy-blue running shoes,
bare hands).

Create ONE animation sprite sheet: one 4:3 landscape image at the highest resolution, exactly 12 frames in a
4-column x 3-row grid, read left to right, top to bottom. Each frame sits centred in its own equal invisible cell
with clear empty margin; no part of him crosses into another cell. Full body head to shoes in every frame, never cropped.
Side view at eye level, he faces RIGHT in the classic beat 'em up three-quarter side view (chest turned slightly
toward the viewer). Same camera distance and same size in every frame: when standing he is 80% of the cell height,
feet on the same baseline. Consecutive frames are small, even steps of one continuous motion like 24 fps animation,
so they play back smoothly; planted feet stay planted (no sliding) and his proportions never change.
No gloves, no hand wraps, no weapons, no props, no other people.
Background flat pure chroma-key green (#00FF00) everywhere: no gradient, no floor, no cast shadow, no motion blur, no
dust, sweat spray or impact effects, no text, numbers, borders or grid lines. Photorealistic, sharp focus, soft key
light from the upper left. Crisp clean edges around the body and hair with NO white outline, halo or glow.

FRAMES: a cocky Muay Thai idle taunt he does while waiting for opponents, eyes on the viewer's right.
1. Guard stance.
2. Dropping his hands, rolling his neck to the left.
3. Rolling his neck to the right.
4. Rolling his shoulders back.
5. Wiping his nose with his right thumb, smirking.
6. Bouncing lightly on his toes, hands loose and low.
7. Lifting his lead knee (a quick knee check in the air).
8. Foot back down, hands loose.
9. Extending his right hand forward, palm up.
10. Beckoning with his fingers: "come on".
11. Still beckoning, a confident grin.
12. Hands back up into the guard stance of frame 1.
```
