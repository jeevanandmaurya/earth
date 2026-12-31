# The land is grown

The app holds no map of what covers the land. Forests, meadows, fields, deserts, ice, wetlands and the open part of towns come out of their causes, for every place, at any distance. What is seen from space is the same land that lies under the feet.

| Step | Where | What happens |
|---|---|---|
| Causes | `web/src/growth.js` | Everything known of a map tile (7.5 degrees) goes into one packet: heights, water level, rivers, warmest and coldest month, ice, rock, 33 numbers of climate and soil, how green the year is, how many people live there, how high they build and since when. |
| Mixture | `web/assets/cover.bin` | For every block of 15 km the share of each kind of land, as measured. A statistic, not a picture: it says how much, never where. |
| Rules | `web/assets/growth.bin` | Learned from the real Earth: which spot gets what. 110 small decision trees of 7 questions each. |
| Unrest | `pipeline/grow/src/land.rs` | Fire, storm, clearing, who owned what: three processes in four sizes (2.6 to 30 km), as strong as makes the grown land about as patchy as the real one. |
| Growing | `web/src/fast/grow.wasm` | Rust, compiled to WebAssembly. Causes, rules, unrest, then every block is brought to its mixture. About half a second for a tile, twice that on battery, in `grower.js`: up to three at once, for `landworker.js`. |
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

`growth.bin` is the four numbers of the unrest as float32, then OUT.rules. `sh pipeline/grow/build.sh` makes the WebAssembly. After either: `python pipeline/colour/globe/globe.py`, then `node tools/build-tree.mjs`.

## Not done

- `?gpu=1` (ground on the graphics card) still takes the climate alone for woods and fields.
- Unrest is not tied to real events; the date of a clearing or a fire is not a stored fact.
