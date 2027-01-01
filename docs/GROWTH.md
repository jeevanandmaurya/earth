# The land is grown

The app holds no map of what covers the land. Forests, meadows, fields, deserts, ice, wetlands and the open part of towns come out of their causes, for every place, at any distance. What is seen from space is the same land that lies under the feet.

| Step | Where | What happens |
|---|---|---|
| Causes | `web/src/growth.js` | Everything known of a map tile (7.5 degrees) goes into one packet: heights, water level, rivers, warmest and coldest month, ice, rock, 33 numbers of climate and soil, how green the year is, how many people live there, how high they build and since when. |
| Mixture | `web/assets/cover.bin` | For every block of 15 km the share of each kind of land, as measured. A statistic, not a picture: it says how much, never where. |
| What was learned | `web/assets/growth.bin`, `pipeline/grow/src/net.rs` | A function with 0.92 million numbers of one byte, fitted to the real Earth: from 29 causes at a spot and 54 of its surroundings to the shares of ten kinds of land. |
| Missing facts | `web/assets/growth.bin` | What no cause tells: which wood was cleared, whose land was divided how, where it burned. Six small whole numbers for every 7.4 km, and only how far they are from what the causes let expect. 4.7 MB for the Earth. |
| Growing | `web/src/fast/grow.wasm` | Rust, compiled to WebAssembly: causes, missing facts, the function, then every block is brought to its mixture. 1.3 to 1.5 s for a tile, up to three at once (`grower.js`, for `landworker.js`). |
| From afar | `web/src/globeworker.js`, `pipeline/grow/src/world.rs` | The whole globe and the largest pieces of ground (cells of 4.9 km and more) from the mixtures alone, live. From cells of 2.4 km down it is the grown land. |
| Close by | `coverRow` in `web/src/terrain.js` | Inside a cell of 1.85 km woods and fields lean as they do in the whole region (`lean`): fields into the valley floors here, woods along the streams there. Single plots are laid out only where a cell of the ground is smaller than 120 m. |

Nothing in the engine is left to chance any more. Until 2027-01-01 there were 110 decision trees and after them three processes of random unrest, which made the land as patchy as the real one with the patches in the wrong places.

## How good it is

Learned on three quarters of all map tiles, examined on the other 137, which it has never seen (cells of 1.85 km). Explained: how much of the real pattern inside the blocks of 15 km is right; 0 is a flat mixture, below 0 worse than that.

| | Right kind of land | Explained |
|---|---|---|
| The mixture of the blocks alone | 88.2 % | 0 % |
| The trees of before, with unrest | 85.8 % | -55 % |
| The best function of the causes alone (4.4 million numbers) | | 23 % |
| What the app shows: causes and missing facts | 94.6 % | 74 % |

So about a quarter of the pattern follows from heights, water, climate, rock, soil and people. The rest is history, and has to be known.

**The causes must be the same to the last bit.** The missing facts are stored as the distance from what the causes foresee, so they can only be read with exactly the causes they were written with. The learner was once given heights without their fine level, 70 m off; the app decoded rubbish and nothing said so. Now each tile carries a check number (`astray()` in `wasm.rs`, `tests/growth.test.mjs`), a tile that does not fit is shown from its causes alone, and `net.rs` uses only + - x / and square roots in a fixed order.

## Learning again

```
git archive d46e611 web/assets/cover.bin web/assets/packs | tar -x -C REAL      # the last version with the real map of cells
export PACKETS=...                                                              # a folder for 830 MB
node pipeline/grow/packets.mjs $PACKETS REAL/web/assets                          # 10 s
(cd pipeline/grow/learn/feed && cargo build --release)                           # hands the causes to Python
export FEED=.../feed.dll                                                         # what that made
cd WORK                                                                          # a folder for 4.5 GB; the scripts of pipeline/grow/learn on PYTHONPATH
python prep.py                                                                   # 1 minute
python slim.py 900 .003 6 NAME                                                   # 15 minutes on a small graphics card. .003: the price of a stored bit
python out.py NAME
grow store $PACKETS NAME.net NAME_e NAME.store                                   # cargo build --release --bin grow
grow known $PACKETS NAME.net NAME.store                                          # the exam, as the app does it
python join.py NAME                                                              # into web/assets/growth.bin
```

`sh pipeline/grow/build.sh` makes the WebAssembly. After either: `node tools/build-tree.mjs`. When the order of a sum in `net.rs` or anything in `gather()` changes, packets and store have to be made again.

## Held against photos from the space station

`pipeline/iss`: 9,229 clear photos by astronauts were listed (NASA Johnson Space Center, Gateway to Astronaut Photography of Earth, https://eol.jsc.nasa.gov/SearchPhotos/), 300 small ones tried and 92 placed on the map to within a cell, by their relief, water and cover (`reg.py`). `pairs.py` and `views.mjs` show a photo and the app from the same height on the same day. None of it is in the app. What they showed:

- Patches of moor and grass, 500 m wide and drawn at random, covered all dry land from high up. They are now drawn only where a pixel covers less than 60 m.
- The south was painted in July, its winter, and the green valleys of dry countries were gone. Each half of the Earth is now painted in its own summer (`summer` in `land.js`).
- From high up fields swallowed the woods between them.
- What is smaller than 1.85 km follows the causes only a little: a function learned on 59 photos explains 12 % of the pattern on 26 others, and light on the relief 1 %. It is not used.

## One land at every distance

There used to be four finished pictures of the globe, and between 60 and 6 km of cell size they were blended into the ground: a dive went from one Earth to another. Now every piece carries the colour of its own summer, at any size, and the globe (`uSeaA`, `uSeaB`: this month and the next, `uJuly`: that summer) only says by how much today differs from it, and where snow lies. The brightness of the picture (exposure, light meter, film, dimming) follows one curve over the whole height, `aloft` in `web/src/look.js`; before, each changed on a short stretch of its own and the ground became twice as bright within a second.

Measured over Burgundy, the same ground from step to step, each 28 % closer: at most 12 of 255 instead of 19. `tests/globe.test.mjs` holds afar and close by together: colour within 6 %, woods and fields within 3 points, the pattern the same.

## Seen from space

Until 2027-01-01 the Earth looked soft below some 4,000 km. The grid was fine enough; what lay on it was not. Four causes:

- **Forest and field had nearly the same colour.** The rules of colour were learned from blocks in which everything is mixed. `facts.bin` now holds how much each region's own trees, shrubs, grass, fields and bare ground differ from the rules: 1.25 degrees, four seasons, 246 kB, learned from measured colours at 11 km (MODIS) and 40,000 spots of one pure kind (Sentinel-2). `pipeline/colour/regions.py` learns, `pack/regions.mjs` packs; `landcolor.js` and `world.rs` read the same table. On cells it has never seen (every fourth block of 1 degree), July: error of brightness 0.0114 -> 0.0070, differences between neighbours 0.0159 -> 0.0175 (real 0.0195), pattern 0.71 -> 0.81. The measured colours are for screens, the rules are satellite bands: `INV` turns one into the other.
- **Rivers ended at cells of 900 m**, and where they were narrower than a cell they were taken for roads. They now go up to cells of 5 km, each with its share of the colour of a cell (`thread` in `terrain.js`).
- **One small picture of noise was repeated every 4 and 23 km** and showed as a weave. `nq` in `shaders/terrain.js` never repeats. Its strength is measured: land of one kind differs by 6 % between places 11 km apart, 8 % over 40 km.
- **Haze** of an ordinary summer's day counted as the thick air of the horizon (`post.js`).

**In motion.** The history has the size of the screen, whatever size the pictures are drawn at when the graphics card is busy, and each picture adds its shifted dots to it (`TAA_FS`). What is fine enough to be seen is judged by the pixels of the screen (`cam.focal`, `uFine`). Over India from 2,000 km, drawn at 60 %: difference to the full picture 3.3 -> 1.5 standing, 3.3 -> 1.9 moving.

## Not done

- Deserts are soft from high up: the facts of rock and sand are 22 km wide, and nothing says yet how rock follows the relief there.
- Fields are one colour from 100 to 400 km up; each stands out only closer by.
- `?gpu=1` (ground on the graphics card) still takes the climate alone for woods and fields.
- Inside a cell of 1.85 km nothing tells where a clearing or a lake shore runs, beyond relief and streams.
