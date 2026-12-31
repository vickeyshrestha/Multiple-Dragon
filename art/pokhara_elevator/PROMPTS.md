# Pokhara elevator: tall city view (stage 3-2)

The glass elevator window pans up through one tall picture during the whole ride, starting at street level and
ending on the rooftop view. When the lift arrives, the real rooftop picture (`public/sprites/bg_pokhara_night.png`,
copied here as `ref_rooftop_view.png`) fades in on top, so the top of the tall picture only has to frame the same sky,
mountains, moon, lake and city. It must not show the rooftop deck or railing.

## What to give Nano Banana

1. `canvas.png` (1376 x 2446, portrait 9:16). The top 540 px are the real rooftop view, cut just above the railing.
   Everything below is flat grey.
2. `ref_rooftop_view.png` as a second reference for style and colours.

## Prompt

> Fill in the flat grey part of the first image so the whole picture becomes ONE continuous, very tall, portrait
> photograph of Pokhara, Nepal at night. Keep the top part exactly as it is (starry sky, full moon with halo, the
> Annapurna range with Machapuchare, the dark hills, the World Peace Pagoda lit on the ridge, Phewa Lake with lights
> reflecting, the glowing city). Below it, continue the city downward as if a camera on a glass elevator is sliding
> down the outside of a tall hotel tower: first more rooftops and streets of the town seen from high up, then closer
> rooftops with water tanks, prayer flags and satellite dishes, then the upper floors of the neighbouring buildings
> almost at eye level (lit windows, balconies, neon and LED shop signs, hanging lanterns), and at the very bottom the
> busy Lakeside street at street level: shop fronts, a few parked scooters, street lamps, warm and teal lights,
> wet road reflections. Same photographic style, colours (deep blue night, warm orange and teal city lights), sharpness
> and lighting as the top part. No rooftop deck, railing, fence, glass frame, elevator parts or people in the
> foreground. No text, no watermark. The left and right edges must stay full of scenery all the way down
> (nothing cropped or blank). The seam between the top part and the new part must be invisible.

If the result keeps a visible line where the grey started, or redraws the top differently, try again or ask:
"keep the top 540 pixels identical to the reference and blend the seam".

## After generating

Save the picture to `C:\Users\logon\Downloads\Pokhara Elevator\` (any name). Claude then:
- scales it to 1376 px wide;
- lays the exact top 540 px of the real rooftop view back over it with a soft 60 px blend;
- saves it as `public/sprites/bg_pokhara_elevator_tall.png` and adds it to the sprite loader.

The game picks it up automatically (`bgTallImg` in `renderStage3Elevator`, src/stage3Assets.ts).
