# Format of one tradition (working files; merged into data/anthroposphere/styles.yaml and docs/features/styles.yaml)

One file per group: `traditions:` (map) and `sources:` (map). Facts in our own words, never copied sentences. Every number: value or [least, most], unit in the key name,
source number and confidence. Estimates are allowed and welcome, but listed in `guess`. No single city or building may be named in a rule: a tradition is a region, a time, a way of building.

```yaml
traditions:
  gothic:                                  # lower case id, unique
    name: Gothic
    family: europe                         # europe | modern | wood | islamic | south_asia | east_asia | southeast_asia | pacific | africa | americas | self_built
    from: [romanesque]                     # traditions it grew out of (ids, may be empty)
    when: [1140, 1530]                     # years in which it is built as a living tradition; 2100 when it is still built
    again: [[1840, 1910, 0.25]]            # revivals: from, to, strength 0..1 against the first period. [] when none
    where: { default: 0, FRA: 3, 'GBR IRL': 2.5, DEU: 2.5 }   # weight 0..5 by ISO 3166 alpha-3 code: how common among the buildings of its time there. 5: nearly all
    boxes: [[-5, 42, 10, 52]]              # optional [west, south, east, north]: only inside these (part of a large country)
    climate: [Cfb]                         # optional: only in these Koeppen classes (first letters allowed)
    use: { faith: 1, palace: 0.6, civic: 0.6, shop: 0.2, house: 0.15, flats: 0, work: 0 }  # 0..1: how usual for a building of that use, in its time and place
    wealth: [0.5, 1]                       # owner's wealth in that society, 0 poorest .. 1 richest, for which it is usual
    town: { centre: 1, ring: 0.3, edge: 0.05, village: 0.4 }   # 0..1 where in a settlement
    front:                                 # numbers of an ordinary front of this tradition (house or usual monument, say which in `note`)
      storeys: [2, 4]
      storey_m: [3.0, 4.2]                 # floor to floor, ground floor
      storey_ratio: 0.85                   # height of a storey against the one below
      bay_m: [2.4, 3.8]                    # spacing of openings
      bays: [3, 5]                         # openings side by side in a usual front
      symmetry: 0.8                        # 0..1: how strictly the front mirrors about its middle
      rhythm: A                            # A equal | ABA stressed middle | AABAA | ABAB alternating | free
      base: 0.12                           # part of the front's height: plinth, heavy ground floor
      top: 0.1                             # part of the height: frieze, cornice, parapet, attic
      solid: 0.7                           # part of the front that is wall and not opening
    window: { wide: 0.45, ratio: 2.2, sill_m: 0.9, panes: [2, 4], shutter: none, screen: none }  # wide: width / bay; ratio: height / width; shutter: none | louvre | board | roller ; screen: none | jali | mashrabiya | paper | lattice | grille
    arch: { pointed: 0.8, trefoil: 0.1, flat: 0.1 }    # share of openings by kind, words below
    arch_rise: 1.5                         # height of the curved part / half the width (round = 1)
    column: { clustered: 0.8, round: 0.2 } # kinds below; {} when none
    column_ratio: 11                       # height / lower diameter
    column_gap: 4                          # clear gap / diameter, 0 when none
    roof: { gable: 0.85, pyramid: 0.15 }   # kinds below
    pitch_deg: [48, 62]
    eave_m: 0.2                            # how far the roof stands out
    lift: 0                                # rise of the eave at the corner / half the eave length (East Asia: 0.03..0.15)
    dome: {}                               # kinds below with share of monuments, {} when none
    crest: { pinnacle: 0.5, cross_finial: 0 }   # what stands on the roof line, kinds below, share
    corner: buttress                       # plain | quoins | pilaster | buttress | column | rounded | chamfer | tower | post | log_ends | batter | horn
    cornice: { kind: corbel_table, high: 0.03, out_m: 0.25 }   # high: part of the front's height; kinds: none | flat_band | classical | corbel_table | dentil | bracket | dougong | muqarnas | cyma | parapet | crenel | overhang | fretboard | ring_beam
    bands: { zigzag: 0.05, scroll: 0.2 }   # ornament in horizontal bands: pattern words below, share of ordinary-to-good buildings that have it
    fields: { tracery: 0.5, rosette: 0.2 } # ornament filling areas or openings
    relief_m: 0.12                         # usual depth of the ornament; 0 when only painted
    wall: { stone: 0.7, brick: 0.3 }       # render brick boards panel stone corrugated tiles planks logs infill mud curtain thatch bamboo concrete
    colours: { wall: ['#cfc4a8', '#b9ad92'], trim: ['#ddd4bd'], accent: ['#7a3b2a'], roof: ['#5a5f66'] }   # sRGB, as weathered in daylight; accent: painted or glazed ornament
    materials_roof: { slate: 0.6, tile: 0.4 }   # tile shingle slate seam corrugated thatch flat slab lead glazed_tile stone wood
    everyday: { arch: 0.15, column: 0, cornice: 0.1, bands: 0.05, fields: 0.02, roof: 0.8, colours: 0.9, window: 0.6 }  # 0..1: what an ordinary house of the same place and time takes over
    everyday_words: one or two plain sentences, what an ordinary house looks like in this tradition
    tell: how one tells it from its neighbours in a picture, one plain sentence
    respect: only when needed: signs that must not be mixed or used as decoration
    note: which building the front numbers describe
    guess: [solid, wealth, town]           # names of the fields that are estimates
    sure: observed                         # measured | observed | estimated
    src: [e1, e4]                          # keys of sources
sources:
  e1: { title: ..., author: ..., year: 1998, url: 'https://...', terms: facts only }
gaps: [what could not be found]
```

Words
- arch: flat segmental round stilted basket horseshoe pointed lancet four_centred ogee trefoil multifoil cusped parabolic triangular corbelled trapezoid chaitya circle bracketed
- column: doric tuscan ionic corinthian composite salomonic round square octagon clustered slender_marble baluster lotus_bracket square_bracket carved_wood turned_wood chamfered_wood plain_post red_post tree_trunk mud_pier brick_pier iron_cast pilotis fin caryatid none
- roof: flat gable hip half_hip hip_gable (East Asian xieshan, irimoya) pyramid cone mansard gambrel shed butterfly sawtooth vault barrel_ridge dome_roof tiered saddle (raised ends) joglo jurong chala (curved Bengal) stepped_gable bell_gable monitor beehive terrace
- dome: half saucer pointed onion bulb ribbed conical bell shikhara stepped lantern umbrella
- crest: pinnacle cross_finial crescent_finial kalasha chimney dormer merlon stepped_merlon balustrade urn antefix ridge_comb ridge_end (chiwen, shachihoko) chofa swallowtail horn_finial wind_tower toron_spikes lightning_rod tank rebar parapet_gable widow_walk cupola
- pattern: interlace star4 star6 star8 star10 star12 meander fret step_fret scroll wave guilloche rosette palmette egg_dart bead_reel dentil zigzag lozenge checker triangle_row diaper herringbone basketweave voussoir rustication fluting tracery lattice_square lattice_diagonal lattice_hex ice_crack jali mashrabiya tile_quarter tile_star sawn_lace carved_board bargeboard knot muqarnas arabesque calligraphy_band (never readable) dancheong painted_blocks mud_relief lotus_row kala cloud_scroll sennit weave fish_scale half_timber slat_screen strip_window curtain_grid panel_joint fin_rows sgraffito mosaic_bits
- need another word? add it with one line of explanation under `new_words:`
