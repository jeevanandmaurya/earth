# Clues that give a country away

What a GeoGuessr player looks at beside the road, and how much of it the app shows. The tables are written by a program:
`node tools/clues.mjs d7d4a3c --write` (before = commit d7d4a3c).

- **researched**: countries with a value in `docs/features` that is not marked as an estimate. A dash means that there is no table by country for it.
- **in the data**: countries whose value differs from the default of the world in `data/anthroposphere`.
- **drawn**: the drawing code reads it.
- **kinds told apart**: how many different versions of it there are on Earth.

## Audit

<!-- audit -->
| clue | researched | in the data before | now | drawn before | now | kinds told apart before | now |
|---|---|---|---|---|---|---|---|
| driving side | 223 | 66 | 66 | yes | yes | 2 | 2 |
| centre line: colour, double | 105 | 46 | 44 | yes | yes | 5 | 5 |
| centre line: solid line of another colour, dash and gap | 93 | 0 | 7 | no | yes | 0 | 5 |
| edge line: colour, dashes | 101 | 59 | 58 | yes | yes | 5 | 5 |
| bollards and roadside posts | 107 | 97 | 106 | yes | yes | 24 | 48 |
| utility poles and wires | 59 | 186 | 190 | yes | yes | 51 | 57 |
| kerb paint | – | 41 | 42 | yes | yes | 7 | 8 |
| guard rails | – | 0 | 3 | no | yes | 0 | 5 |
| warning sign: shape, ground, border | 87 | 73 | 71 | yes | yes | 4 | 4 |
| stop sign: word | 64 | 53 | 61 | yes | yes | 13 | 22 |
| direction signs: colours | 33 | 127 | 126 | yes | yes | 13 | 15 |
| direction signs on small roads | 33 | 0 | 31 | no | yes | 0 | 5 |
| sign posts and backs of signs | 25 | 29 | 40 | yes | yes | 7 | 13 |
| speed limits | 70 | 0 | 67 | no | yes | 0 | 19 |
| bend boards (chevrons) | 27 | 0 | 30 | no | yes | 0 | 9 |
| road number shields | – | 0 | 36 | no | yes | 0 | 7 |
| kilometre stones | 15 | 0 | 15 | no | yes | 0 | 7 |
| town name boards | 7 | 0 | 22 | no | yes | 0 | 7 |
| street name boards | 61 | 0 | 55 | no | yes | 0 | 10 |
| letter boxes | 80 | 0 | 80 | no | yes | 0 | 12 |
| number plates: ground front and back, shape | 220 | 37 | 57 | yes | yes | 17 | 19 |
| number plates: bands, rim, ink, letters | 220 | 0 | 52 | no | yes | 0 | 26 |
| taxis and three-wheelers | 40 | 74 | 93 | yes | yes | 15 | 35 |
| minibuses in their colours | 54 | 0 | 16 | no | yes | 0 | 15 |
| typical cars | – | 221 | 221 | yes | yes | 8 | 8 |
| language and script on boards | 223 | 0 | 223 | no | yes | 0 | 179 |
| house walls | 224 | 222 | 222 | yes | yes | 99 | 99 |
| roofs | 224 | 221 | 221 | yes | yes | 68 | 68 |
| fences and yard walls | – | 104 | 104 | yes | yes | 43 | 43 |
| water tanks and sun heaters on roofs | 15 | 134 | 133 | yes | yes | 10 | 12 |
| soil at the roadside | – | 142 | 142 | yes | yes | 24 | 24 |
<!-- /audit -->

## Look-alikes

A pair counts one difference for each clue of the table that is drawn and looks different: other shapes or words, colours more than 45 of 255 apart in a channel,
other languages on more than 60 percent of the boards. It measures the pictures, not the truth: where a clue is unknown for one country it is left out there or keeps
the default, and that also counts as a difference. Only what holds for the whole country is compared, not the zones within it.

<!-- pairs -->
632 pairs (129 chosen by hand, 503 more that share a border):

| | before | now |
|---|---|---|
| pairs with fewer than one difference | 49 | 18 |
| pairs with fewer than 3 differences | 153 | 46 |
| pairs with fewer than 5 differences | 261 | 98 |
| differences per pair, on average | 5.6 | 10.9 |
<!-- /pairs -->

<!-- examples -->
| pair | before | now | what differs now |
|---|---|---|---|
| ARG-URY | 3 | 9 | bollards and roadside posts, utility poles and wires, direction signs: colours, sign posts and backs of signs, speed limits, road number shields, street name boards, letter boxes, taxis and three-wheelers |
| ARG-CHL | 7 | 14 | centre line: colour, double, centre line: solid line of another colour, dash and gap, utility poles and wires, direction signs: colours, direction signs on small roads, speed limits, road number shields, street name boards, letter boxes, number plates: ground front and back, shape, number plates: bands, rim, ink, letters, house walls, roofs, fences and yard walls |
| IDN-MYS | 8 | 16 | bollards and roadside posts, utility poles and wires, stop sign: word, direction signs: colours, speed limits, bend boards (chevrons), road number shields, kilometre stones, letter boxes, number plates: ground front and back, shape, number plates: bands, rim, ink, letters, taxis and three-wheelers, typical cars, language and script on boards, roofs, fences and yard walls |
| MYS-THA | 8 | 15 | centre line: colour, double, bollards and roadside posts, utility poles and wires, kerb paint, stop sign: word, sign posts and backs of signs, speed limits, road number shields, kilometre stones, street name boards, number plates: ground front and back, shape, number plates: bands, rim, ink, letters, taxis and three-wheelers, typical cars, language and script on boards |
| IDN-THA | 10 | 19 | centre line: colour, double, bollards and roadside posts, utility poles and wires, kerb paint, stop sign: word, direction signs: colours, sign posts and backs of signs, speed limits, bend boards (chevrons), road number shields, kilometre stones, street name boards, letter boxes, number plates: ground front and back, shape, taxis and three-wheelers, typical cars, language and script on boards, roofs, fences and yard walls |
| RUS-UKR | 6 | 11 | bollards and roadside posts, utility poles and wires, direction signs on small roads, speed limits, letter boxes, number plates: bands, rim, ink, letters, taxis and three-wheelers, language and script on boards, house walls, roofs, fences and yard walls |
| KAZ-RUS | 3 | 14 | bollards and roadside posts, direction signs on small roads, sign posts and backs of signs, speed limits, bend boards (chevrons), road number shields, kilometre stones, town name boards, street name boards, letter boxes, taxis and three-wheelers, house walls, roofs, fences and yard walls |
| KAZ-UKR | 5 | 14 | bollards and roadside posts, utility poles and wires, sign posts and backs of signs, speed limits, bend boards (chevrons), road number shields, kilometre stones, town name boards, street name boards, letter boxes, number plates: bands, rim, ink, letters, language and script on boards, roofs, fences and yard walls |
| KEN-UGA | 1 | 7 | centre line: colour, double, bollards and roadside posts, kilometre stones, letter boxes, minibuses in their colours, house walls, water tanks and sun heaters on roofs |
| KEN-TZA | 1 | 5 | centre line: colour, double, bollards and roadside posts, number plates: ground front and back, shape, minibuses in their colours, water tanks and sun heaters on roofs |
| TZA-UGA | 2 | 7 | bollards and roadside posts, kilometre stones, letter boxes, number plates: ground front and back, shape, minibuses in their colours, language and script on boards, house walls |
| NOR-SWE | 5 | 14 | centre line: colour, double, centre line: solid line of another colour, dash and gap, bollards and roadside posts, guard rails, warning sign: shape, ground, border, direction signs: colours, direction signs on small roads, speed limits, road number shields, street name boards, letter boxes, language and script on boards, house walls, roofs |
| FIN-SWE | 3 | 12 | centre line: solid line of another colour, dash and gap, edge line: colour, dashes, bollards and roadside posts, guard rails, speed limits, bend boards (chevrons), road number shields, street name boards, letter boxes, language and script on boards, house walls, roofs |
| FIN-NOR | 5 | 12 | centre line: colour, double, centre line: solid line of another colour, dash and gap, edge line: colour, dashes, bollards and roadside posts, warning sign: shape, ground, border, direction signs: colours, direction signs on small roads, bend boards (chevrons), road number shields, letter boxes, language and script on boards, house walls |
| BGD-IND | 4 | 13 | centre line: solid line of another colour, dash and gap, bollards and roadside posts, utility poles and wires, kerb paint, stop sign: word, speed limits, kilometre stones, town name boards, street name boards, letter boxes, number plates: ground front and back, shape, taxis and three-wheelers, language and script on boards |
| IND-LKA | 9 | 15 | centre line: solid line of another colour, dash and gap, bollards and roadside posts, utility poles and wires, kerb paint, warning sign: shape, ground, border, speed limits, kilometre stones, town name boards, street name boards, number plates: ground front and back, shape, taxis and three-wheelers, language and script on boards, roofs, water tanks and sun heaters on roofs, soil at the roadside |
| IND-PAK | 3 | 12 | centre line: solid line of another colour, dash and gap, bollards and roadside posts, utility poles and wires, kerb paint, sign posts and backs of signs, speed limits, kilometre stones, town name boards, letter boxes, taxis and three-wheelers, language and script on boards, house walls |
| BGD-LKA | 9 | 12 | bollards and roadside posts, utility poles and wires, warning sign: shape, ground, border, stop sign: word, speed limits, letter boxes, number plates: ground front and back, shape, taxis and three-wheelers, language and script on boards, roofs, water tanks and sun heaters on roofs, soil at the roadside |

Still fewer than 3 differences: EST-LVA (2: letter boxes, language and script on boards); MWI-ZMB (2: minibuses in their colours, house walls); BEN-TGO (0: nothing); HND-SLV (0: nothing); HND-NIC (1: number plates: bands, rim, ink, letters); TJK-UZB (1: language and script on boards); DJI-SOM (2: language and script on boards, house walls); GIN-SLE (1: language and script on boards); GMB-GNB (1: language and script on boards); SLB-VUT (1: driving side); TON-WSM (0: nothing); FJI-TON (0: nothing); NIU-WSM (0: nothing); COK-NIU (0: nothing); NIC-SLV (1: number plates: bands, rim, ink, letters); GIN-GNB (1: language and script on boards); KIR-VUT (1: driving side); FJI-TUV (0: nothing); KIR-TUV (0: nothing); FJI-KIR (0: nothing); COK-WSM (0: nothing); KIR-SLB (0: nothing); GUM-MNP (1: utility poles and wires); CMR-COG (2: number plates: ground front and back, shape, taxis and three-wheelers); CMR-GNQ (2: number plates: ground front and back, shape, language and script on boards); CIV-GIN (2: number plates: bands, rim, ink, letters, taxis and three-wheelers); SOL-SOM (0: nothing); NIC-PAN (0: nothing); BFA-TGO (2: house walls, roofs); BEN-BFA (2: house walls, roofs); DJI-SOL (2: language and script on boards, house walls); GRD-KNA (0: nothing); KNA-VIR (0: nothing); BEN-NER (2: house walls, roofs); GRD-VCT (1: number plates: ground front and back, shape); LCA-VCT (1: number plates: ground front and back, shape); BFA-NER (2: house walls, roofs); ABW-CUW (2: number plates: ground front and back, shape, number plates: bands, rim, ink, letters); DMA-GRD (0: nothing); DMA-VCT (1: number plates: ground front and back, shape); NER-TCD (0: nothing); CYM-JAM (2: number plates: ground front and back, shape, number plates: bands, rim, ink, letters); MLI-NER (1: minibuses in their colours); ATG-KNA (0: nothing); IRQ-KWT (2: kerb paint, house walls); IRQ-SYR (1: house walls).
<!-- /examples -->

Most pairs that are left are small islands, for which there is nothing in the research either, and groups for which it knows one common look
(Honduras, El Salvador and Nicaragua; Togo and Benin; Guinea, Guinea-Bissau, Gambia and Sierra Leone).

## Where it stands

- `data/anthroposphere/clues.yaml`: facts per country, sorted by property and value. They come after `countries.yaml` and before its zones.
- `data/anthroposphere/writing.yaml`: languages on boards by country and region, shop words, board colours, street names.
- `web/src/clues.js` puts things beside the road, `web/src/marks.js` paints and builds them, `Kits.writer` in `web/src/kit.js` says what boards read at a point.

## Doubtful or left open

- **Rows marked estimated in the research were left out**: most chevrons, bollards of about half the countries, direction signs of Austria, Slovakia, Hungary, the Baltics, India, southern Africa, Central Asia and most of Latin America.
- **Without a source, common knowledge**: colours of road number signs (`signs.route`), bend boards of GBR, IRL, CAN, MEX and ITA, kilometre stones of FRA, MAR and VNM, some town name boards, minibus colours outside ETH, HKG, TUN, SEN and NGA, all street names.
- **Shields have no shape**: every road number stands in a rectangle, also where the real one is a shield (United States, Mexico, Argentina, Brazil).
- **Kilometre stones stand every 500 m**, twice as often as in reality, or one would hardly ever be met.
- **Names of towns are Latin only**: `places.bin` holds no local spellings. Boards at the town limit show the local word for welcome above it where another script is used; real ones show the name.
- **Number plates** follow the grouping of letters and digits, but always in Latin letters and digits. All cars of one body in a country carry the same number.
- **Regions of a language** are circles round points chosen by hand; a border can be some tens of kilometres off. The boxes of Indian pole types are as rough.
- **Letter fonts** come from the computer. A script without a font there shows boxes.
- **Kerb paint, guard rails, fences, typical cars and roadside soil** have no table by country in the research, so they were hardly changed.
