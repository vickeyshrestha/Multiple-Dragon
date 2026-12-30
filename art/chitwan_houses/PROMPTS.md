# Chitwan village houses: Nano Banana prompts

Same method as the Kathmandu and Pokhara shops (`art/buildings/kathmandu_fronts.jpeg` + `kathmandu_walls.jpeg`): two
square green-screen sheets per set of nine houses, a 3 x 3 grid each.
- **Sheet A, fronts:** the front of each house.
- **Sheet B, side walls:** the side wall of the same nine houses, in the same grid order.

The game joins each front with its side wall into a little box that turns as the street scrolls (pseudo-3D).

How to use:
1. Paste the **Sheet A** prompt in a new chat and generate until all nine fronts follow the rules (checklist at the
   bottom).
2. In the **same chat**, attach the good Sheet A image and paste the **Sheet B** prompt.
3. Save them as `chitwan_fronts.png` and `chitwan_walls.png` in `Downloads\Chitwan`.
4. Optional, later: **Set 2** (nine more houses, so fewer repeats along the stage), same two steps.

Attaching `art/buildings/kathmandu_fronts.jpeg` to the Sheet A prompt as a layout and scale reference helps ("follow
the grid, framing and scale of this image, not its style or buildings").

---

## Sheet A: fronts (set 1)

```
Create one square image, 2048 x 2048, for a 2D side-scrolling beat-'em-up game set in Chitwan in the Terai lowlands
of southern Nepal (a Tharu farming village beside the national park). The image is a sprite sheet: a 3 x 3 grid of
nine DIFFERENT village houses, each centred in its own equal cell, on one flat pure green (#00FF00) background.

STYLE: high-detail painted game art that looks pseudo-3D: real depth and volume, deep roof overhangs with shaded
undersides, recessed doors and windows, porch posts standing out from the wall, ambient occlusion in corners, visible
material texture (mud plaster, straw thatch, bamboo, weathered wood, rusty tin, brick, clay tiles). Not flat, not
pixel art, not a photo. Realistic proportions, like a modern console brawler's background art.

CAMERA: every house seen straight from the front, camera at standing eye height tilted down only a little (about 10
degrees), so a sliver of the roof's top surface shows. No corner view, no side wall visible, no wide-angle distortion,
vertical lines stay vertical.

GRID RULES (important, the game cuts this sheet by measurement):
- Every house is the SAME WIDTH at the wall, filling about 80% of its cell's width, centred in the cell.
- In each row the three houses stand on the same horizontal line: each sits on its own low raised mud or stone
  plinth whose bottom edge is a straight horizontal line, and that line is at the same height for all three.
- Heights may differ (one or two storeys, different roofs), but nothing touches the cell's edges or crosses into a
  neighbouring cell. Wide green gaps between the houses.

SCALE: real houses for real people. Every front door is about 1.9 m tall and 0.9 m wide; a single-storey house is
about 4 to 4.5 m to the roof ridge, a two-storey one about 7 m. Windows are small, sills about 1 m off the ground. An
adult must look like they could walk through each door standing up.

LIGHT: soft warm late-morning sun from the upper left; shadows only within each house's own forms (under eaves, in
door and window recesses, under porch roofs). Same light on all nine.

NOTHING ELSE: no ground, grass, road, cast shadows on the ground, sky, trees or fences; no people, animals or vehicles;
no text, letters, signs with writing, logos or watermark; no grid lines or borders. Small objects that belong to a
house are fine (clay pots on the plinth, a broom, maize cobs under the eaves, stacked firewood) if they stay on its
plinth and inside its outline.

THE NINE HOUSES, left to right, top row first:

1. Classic Tharu longhouse: long and low, single storey, bamboo-and-reed lattice walls plastered smooth with
   ochre-brown mud and cow dung, the lower third washed darker red-brown. A thick steep golden-brown khar-grass thatch
   roof, neatly trimmed eaves hanging low. Shallow veranda on four rough sal-wood posts. Central wooden door, two tiny
   barred windows. White-clay Tharu relief art either side of the door: elephants, peacocks, a tree of life.

2. Tharu house with a painted veranda and granary: pale beige mud walls with a broad brick-red clay band along the
   bottom, grass thatch sweeping down over a deep veranda on carved posts. A tall cylindrical mud grain store
   (dehari) on the veranda with white handprints and relief patterns. Strings of yellow maize and red chillies under
   the eaves. Low wooden door, a small window with a half-open shutter.

3. Two-storey house with a half balcony: ground floor of thick hand-smoothed light-brown mud walls with darker
   patched repairs, upper floor of wooden planks and woven bamboo panels. A small wooden half balcony juts out from
   the upper floor on the right side only, thin wooden railing, a woven mat drying over it. Rusty corrugated tin roof
   with rust streaks, a few stones holding its edge.

4. Pure mud house, very simple: a small poor family's house made entirely of mud, thick hand-shaped earthen walls
   with rounded corners and finger-smoothing marks, one earth colour with a darker damp band near the base. A low thin
   patchy thatch. One low plank door, one tiny square window hole, a clay water pot beside the door.

5. Old house ready to fall down: an abandoned Tharu mud house close to collapse. Big cracks through the walls, plaster
   fallen away in patches showing the bamboo lattice underneath, one wall corner crumbling into a heap of dry mud on
   the plinth. The thatch sags in the middle, blackened and rotten, holes showing bamboo rafters, grass sprouting. The
   door hangs from one hinge, the window frame is twisted, a leaning wooden prop pole wedged against the front wall.
   Faded traces of old white wall art.

6. Brick house with a flat roof terrace: exposed red brick with grey mortar, two storeys, flat concrete roof used as
   a rooftop terrace with a low brick parapet, a black plastic water tank and laundry on a line. Rusty steel rebar
   sticks straight up from the corner columns, waiting for the next storey. A blue-painted wooden front door beside a
   small shop's rolled-down metal shutter, a concrete half balcony with a short iron railing upstairs.

7. Painted house with a clay-tile roof: single storey, walls painted pastel sky blue over mud brick, faded and peeling
   to brown plaster, a maroon stripe along the base. A sloping roof of handmade red clay tiles (khapada), a few tiles
   slipped or broken, moss on the lower edge. A small porch with a slanting tin awning on two wooden posts and a bench
   under it. Green door, two windows with green shutters.

8. Roadside tea-shop house: single storey, whitewashed mud-brick walls stained yellow-brown near the ground. A wide
   front opening with a wooden counter and folding wooden shutters propped open, a low bench in front, an aluminium
   kettle and glasses on the counter, a blank board above the opening (no writing). Corrugated tin roof, part silver,
   part rusty orange, overhanging the front as a shade. A narrow wooden door at one end.

9. House on stilts: a flood-country house whose living floor of bamboo and plank walls stands about 1.5 m off the
   ground on thick sal-wood posts; the open space underneath holds a firewood stack, a cart wheel and clay pots. A
   wooden ladder-stair at the front up to a small open platform and the door (the door itself is still about 1.9 m
   tall). Steep thatched roof, woven bamboo mat panels in the walls, some newer and paler than others.
```

## Sheet B: side walls (set 1)

Attach the finished Sheet A image, then paste:

```
This attached image is a 3 x 3 sheet of nine Chitwan village house fronts. Now create the matching sheet of their
SIDE WALLS: one square image, 2048 x 2048, the same 3 x 3 grid, on the same flat pure green (#00FF00) background.

Each cell shows the RIGHT-HAND SIDE WALL of the house in the same cell of the attached sheet, seen straight on (as
if you walked round the corner and faced it), as a narrow upright wall:
- Same house, same materials, colours, weathering and light (sun from the upper left) as its front.
- Same height as its front: the plinth, the wall top and the eaves at the same heights as in the attached sheet,
  and the bottom of every plinth in a row on one horizontal line.
- Wall width about half of the front's width (the house is about half as deep as it is wide), centred in the cell.
- The roof seen from the end: the gable or hipped end of the thatch, tin or tile roof with its overhang and thickness
  showing; the flat roof of house 6 shows its parapet, the water tank and the rebar from the side.
- Side details that belong to each house: a small window or a ventilation hole, a side door only where it makes sense,
  firewood or a ladder leaning on the wall, the stilts of house 9 with the space under the floor, the crumbling
  corner, cracks and fallen plaster of house 5, the balcony of house 3 seen from its end.
- Straight-on view, no perspective, vertical lines vertical, nothing touching the cell edges.

Nothing else: no ground, grass, cast shadows on the ground, sky, trees, people, animals, vehicles, text, watermark or
grid lines.
```

---

## Set 2 (optional, later): nine more houses

Use the Sheet A prompt again with this list in place of THE NINE HOUSES, then Sheet B as before.

```
THE NINE HOUSES, left to right, top row first:

1. Farm house with an attached cowshed under one long thatched roof: a mud-walled living room on the left, an
   open-fronted cowshed on the right with rough posts, a straw-filled trough and hay, dung cakes drying in a neat
   pattern on the wall.
2. Prosperous Tharu family house: tall smooth cream mud walls with a terracotta-red base band and white geometric
   borders round the carved double door and windows, a freshly trimmed thick thatch with a decorative ridge, a raised
   mud sitting platform along the front.
3. Half-rebuilt house: the left half old cracked mud and thatch, the right half new raw brick and grey concrete with
   an empty window opening and lashed bamboo scaffolding in front, new shiny tin over the new half, bricks and a cement
   sack on the plinth.
4. Two-storey mud house with a full-width wooden upper veranda under a deep thatch, a carved railing, maize and
   pumpkins drying along it.
5. Small yellow-painted house with a red corrugated tin roof, a tiny front porch with potted marigolds on the plinth,
   a satellite dish on the roof edge.
6. Leaning old bamboo-and-mud storehouse: walls bowed outward, tin patches nailed over holes, a thatch slipping to one
   side, a door tied shut with rope.
7. Brick-and-mud two-storey house with a small rooftop room (a little shed of tin on the flat roof) and a ladder up
   to it, a half balcony on the left upper floor.
8. Tharu house with a carved wooden pillared veranda across the front and a smoke-blackened kitchen end, a clay
   chulo stove visible through the open door's side.
9. Tiny one-room hut of woven bamboo mats on a mud base, a low grass roof, a small wooden door, fishing nets drying
   along the front (a river family's home).
```

---

## Checklist: regenerate if any is true
- Ground, grass, road, cast shadows on the ground, sky or trees are painted.
- The background isn't flat pure green, a house touches its cell edge, or two houses overlap.
- The fronts aren't all the same wall width, or the plinth bottoms in a row aren't on one line.
- A front shows its side or corner (Sheet A), or a side wall isn't the same height as its front (Sheet B).
- A door looks too small or too big for an adult (about 1.9 m on a 4 m single-storey house).
- People, animals, vehicles, text, grid lines or a watermark appear.
- The light comes from a different side on some houses.
