# Light

There is one world, and all light in it has a source: the sun, the moon, the sky they light, street lamps, windows, shop fronts, headlights. Nothing is lit by a constant, and no picture of light is stored.

## The same ground at every distance

What is drawn on the ground (fields, patches of heather, quarters of a town, crowns) appears when a pixel is small enough to show it, never at a distance somebody chose. Before that its mean is drawn, and **that mean is the colour the land engine works out for the place** (docs/GROWTH.md). So from orbit to the street the same ground sends out the same light. Rules in `web/src/shaders/terrain.js`:

- a field: its crop's colour, plus the difference between the land's colour and the mean of all crops here. `farm.js` works that mean out with flooded, tilled and bare ground included;
- open ground: `ex` follows the patches as their mean, and what is drawn is divided by it;
- materials: each texture is divided by its own true mean (its smallest mip);
- trees: the leaves take the colour of the woods here on this day (`uWood`, from `World::surfaces` in `pipeline/grow`); kinds of tree differ around it. `WOODK` 1.13: leaves shade each other, so one leaf is brighter than its wood; measured;
- unevenness: five sheets of noise that lie still on the ground. Nothing slides along with the zoom.

Measured as the light of the same ground, step by step from 240 km to 400 m (1.00 is perfect; r, g, b):

| place | before | now |
|---|---|---|
| Black Forest | 1.9, 1.7, 2.3 | 0.93, 0.88, 1.00 |
| Siberian taiga | 1.8, 1.7, 2.1 | 0.89, 0.77, 0.85 |
| Mongolian steppe | 1.5, 1.3, 1.3 | 1.1 to 6 km |
| Punjab | 0.7 | 0.90, 0.87, 0.87 |
| Iowa | 1.2, 1.1, 1.4 | 0.92, 0.89, 0.88 |

Some 10 % of what is left falls between 96 and 38 km everywhere: there the light of the sky changes from a formula to the measured sky (`probe.js`).

## Night

`lamps.js` says how much light the lamps of a street throw. `nightmap.js` adds up the same thing for the whole globe: built ground (`places.bin`) x light people use there (`light.bin`) x colour of the lamps of the country. Paris: 0.216 on its streets, 0.205 from space. The satellite's picture of the night has left the app; `pipeline/light` still needs it to measure `light.bin`.

Only the camera opens wider the higher it is (`uNightK` in `look.js`), by one smooth curve.

**What stands in a street** is lit by the lamps that stand there, and road, pavement, cars, walls and people all ask the same function: `lampLight(P, n)` in `shaders/glow.js`. (Until 2027-01-01 the road had a formula of its own, nearly twice as strong, and its corners had none: a road like lava beside a black car.) `glow.js` prepares for it, seen from above round the camera:

- the light on the ground in three squares, each eight times as wide as the one before; headlights and shop fronts are added;
- which lamp is nearest, and where its head hangs. Its light comes from there, falls off with the square of the way, glints on paint, glass and wet ground (`lampShine`);
- how high everything stands. From that each of the 64 nearest lamps works out its shadows once, for 512 directions and 128 distances: the least (H - h) / r of what stands nearer. A point is lit if it lies above that line. A pixel looks up six numbers. (Searching along the ray for every pixel gave the same shadows but took 35 ms on a street in Detroit; this takes less than 1.)

Things are taken for solid down to the ground: no light passes under a car. Trees throw no shadow from lamps yet. Shadows of lamps are off on the light setting.

The eye takes lamps for white half way (`white` in `probe.js`), so streets under yellow lamps are warm, not orange. Dust on roads in towns is mostly grey.

## Mirrors

`mirror(P, R, N, rough)` in `shaders/mirror.js` follows the mirrored line of sight through the last picture. Water, window panes, car paint, metal, wet roads, puddles and the mirrors of cars call it. Where the line leaves the picture, the sky and the measured surroundings are shown. What is outside the picture or hidden in it cannot be mirrored. Off on the light setting, for phones.

## Safety

`light()` in `probe.js` refuses a reading of the sky that cannot be light: one wrong bit had turned whole pictures pink or green.
