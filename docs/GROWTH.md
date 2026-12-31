# The land is grown

The app holds no map of what covers the land. Forests, meadows, fields, deserts, ice, wetlands and the open part of towns come out of their causes, for every place, at any distance. What is seen from space is the same land that lies under the feet.

| Step | Where | What happens |
|---|---|---|
| Causes | `web/src/growth.js` | Everything known of a map tile (7.5 degrees) goes into one packet: heights, water level, rivers, warmest and coldest month, ice, rock, 33 numbers of climate and soil, how green the year is, how many people live there, how high they build and since when. |
| Mixture | `web/assets/cover.bin` | For every block of 15 km the share of each kind of land, as measured. A statistic, not a picture: it says how much, never where. |
| Rules | `web/assets/growth.bin` | Learned from the real Earth: which spot gets what. 110 small decision trees of 7 questions each. |
| Unrest | `pipeline/grow/src/land.rs` | Fire, storm, clearing, who owned what: three processes in four sizes (2.6 to 30 km), as strong as makes the grown land about as patchy as the real one. |
| Growing | `web/src/fast/grow.wasm` | Rust, compiled to WebAssembly. Causes, rules, unrest, then every block is brought to its mixture. About half a second for a tile, twice that on battery, in `grower.js`: up to three at once, for `landworker.js`. |
| From afar | `web/src/globeworker.js`, `pipeline/grow/src/world.rs` | The whole globe and all large pieces of ground (cells of 2.4 km and more), live: the same mixtures, the same colours of the same facts, the same unrest as far as it can be seen. .8 s to open the Earth, half a second for a month of the globe, 10 to 50 ms for a piece. No picture is stored. |
| Close by | `coverRow` in `web/src/terrain.js` | Inside a cell of 1.85 km woods and fields lean as they do in the whole region (`lean`): fields into the valley floors here, woods along the streams there. The colour of a spot is that of what stands on it. |

## How good it is

Learned on three quarters of all map tiles, examined on the other 137, which the rules have never seen (cells of 1.85 km):

| | Same cover as in reality | As patchy as reality, 2 / 4 / 7 / 15 / 30 km |
|---|---|---|
| The mixture of the blocks alone | 88.2 % | 14 / 20 / 29 / 43 / 58 % |
| With the rules | 89.7 % | 30 / 36 / 48 / 64 / 75 % |
| With unrest: what the app shows | 85.8 % | 90 / 92 / 93 / 95 / 96 % |

Unrest puts patches in the right number and size, not in the right place; that costs four points and is what makes land look like land. The main roads were tried as a cause and explain nothing that people and towns do not.

## Learning again

```
git archive d46e611 web/assets/cover.bin web/assets/packs | tar -x -C REAL      # the last version with the real map of cells
node pipeline/grow/packets.mjs PACKETS REAL/web/assets                          # 10 s
cd pipeline/grow && RUSTFLAGS="-C target-cpu=native" cargo build --release --bin grow
grow learn PACKETS OUT.rules 110 7 0.25 2500                                    # 1 minute
grow unrest PACKETS OUT.rules                                                   # how strong the unrest has to be: four numbers
grow test PACKETS OUT.rules .6 .5 .9 1.3                                        # 10 s, all unseen tiles
grow border PACKETS OUT.rules                                                   # do the edges of tiles show? below 1: no
```

`growth.bin` is the four numbers of the unrest as float32, then OUT.rules. `sh pipeline/grow/build.sh` makes the WebAssembly. After either: `node tools/build-tree.mjs`.

## One land at every distance

There used to be four finished pictures of the globe, and between 60 and 6 km of cell size they were blended into the ground: a dive went from one Earth to another. Now every piece carries its own July colour, at any size, and the globe (`uSeaA`, `uSeaB`: this month and the next, `uJuly`) only says by how much today differs from July, and where snow lies. The brightness of the picture (exposure, light meter, film, dimming) follows one curve over the whole height, `aloft` in `web/src/look.js`; before, each changed on a short stretch of its own and the ground became twice as bright within a second.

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
- Unrest is not tied to real events; the date of a clearing or a fire is not a stored fact.
