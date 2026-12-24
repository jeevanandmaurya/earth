# Feature definitions: from the sky to a grain of sand

One YAML file per subject. These are researched definitions, not yet read by the engine; `data/` is what the engine reads.
The aim: a place anywhere on Earth can be built, and be checked by a program, without anyone looking at it.

Check a file: `node tools/check-features.mjs docs/features/<file>.yaml` (no argument: all files, with coverage).

```yaml
subject: writing            # same as the file name
summary: two or three plain sentences: what matters most for looking real here, and the biggest mistakes in the app now
features:
  - id: shop_board          # lower case, unique in all files
    name: Painted shop board
    size_m: [0.6, 8]        # smallest and largest size of the thing itself, metres (sand grain: 0.0002)
    seen_from_m: 150        # beyond this it need not be drawn, or only as colour
    where: { countries: [IND, BGD], climate: [Aw], biomes: [tropical_savanna], boxes: [[68, 8, 97, 35]], months: [4, 5], setting: on shops in towns }
                            # any of these; `world: true` for everywhere. Lists are OR inside, AND between. setting: free text
    never: { countries: [KOR], setting: ... }   # where it would be WRONG. Fill this in whenever a wrong place would look absurd
    amount: { per_100m_of_shop_street: [8, 25] }  # how many, how dense, what share
    numbers: { height_m: [0.6, 1.2], letter_height_m: [0.15, 0.5] }   # everything a drawing function needs; unit in the name
    colors: { ground: ['#c8202c', '#f4d21c'], ink: ['#ffffff'] }      # sRGB, or albedo_linear: [r, g, b]
    variants: [flex print, hand painted, tin plate]
    recipe: how code draws it, in steps short enough to implement
    clue: 3                 # how strongly it tells a GeoGuessr player where they are, 0..3
    status: wrong           # done | partly | missing | wrong
    now: web/src/props.js draws random strokes   # what the app does today, with the file
    check: a test a program can run on the data or on a generated chunk, e.g. "no sign in IND uses script Hang"
    sure: observed          # measured (published numbers) | observed (many pictures, player guides) | estimated
    sources: [1, 4]         # numbers from `sources`; may be empty only when sure is `estimated`
tables:                     # facts per country or region; keys ISO 3166 alpha-3, `default` allowed
  script: { default: {...}, IND: {...} }
sources:
  1: { title: ..., url: https://..., terms: facts only }
gaps: [what could not be found out, plainly]
```

Rules
- Facts and numbers in our own words. No copied sentences, no copied pictures, no tables taken over whole from a source that forbids it.
- Never invent a source or a number. If it is a guess, write `sure: estimated`.
- Everything has to run offline in a browser. Assets may be proposed only with their licence (CC0, public domain, OFL) and size; about 50 MB is left for all subjects together.
- Order features by how much they would improve the picture.

## State on 24 December 2026

648 features in ten files, 223 countries and territories in every main table. `node --test tests/features.test.mjs` checks the format, that names used in one table exist in another, that every shop word uses the letters of its language, that Indian states show their own scripts, and that landmarks and regions lie in the right country on the app's own map.

What passing does not mean: about half the entries are `estimated`, and a program cannot tell a good guess from a bad one. Nothing here has been drawn yet.

Known faults and doubts
- `web/assets/countries.bin`: Easter Island is Ecuador (should be Chile), Socotra is Somalia (Yemen), St Helena is Angola (United Kingdom).
- `sky.sky_month`: visibility in the Indian monsoon (July, about 9 km) looks too low and the eastern United States too hazy. Check before use.
- `land.terrain_targets` are estimates: measure them from open 30 m heights before testing terrain against them.
- `writing.words` were checked for spelling, not for what shops really write.
- Rows marked `# as XXX` (27 islands and territories) are copies of a similar place.
- Source 1 of `buildings.yaml` (GEM) is non-commercial: do not ship its tables.
- `roads.corrections` lists 155 changes for `data/anthroposphere/countries.yaml`, not applied yet.
