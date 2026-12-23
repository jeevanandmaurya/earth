# Streets and settlements: what tells countries apart

Definition: `data/anthroposphere/countries.yaml` (a kit per country, inherited world > continent > region > country > zone), `facades.yaml` (wall and window styles), `settlement.yaml` (street plans). Lookup: `web/assets/countries.bin`, a 0.1 degree grid (about 11 km), built by `pipeline/build_countries.py` from Natural Earth (public domain).

## What varies, and what drives it here

| Clue | How it varies | Where |
|---|---|---|
| Driving side | left in Britain, Ireland, Malta, Cyprus, southern and most of eastern Africa, South Asia, Thailand, Malaysia, Indonesia, Japan, Australia, New Zealand [1] | `side` |
| Centre line | yellow in the Americas, East Asia and Norway; white in most of Europe, Australia and most of Africa [2, 3, 4] | `lines.centre` |
| Edge line | yellow in Israel, Jordan, UAE, Singapore, southern Africa*, Ireland (dashed); short white dashes in Sweden, Denmark, Norway; absent in Vietnam [3, 4] | `lines.edge`, `edge_pattern` |
| Dash and gap | US 3 m / 9 m, line 100 to 150 mm wide [5]; New Zealand 3 / 7 [2]; European dashes 1 to 6 m, lines 0.10 to 0.15 m [6] | `lines.pattern`, `width` |
| Poles | holes or ladders in concrete (France, Romania, Hungary, Brazil, Spain), octagonal and crucifix (Mexico), three-pronged (Indonesia, Uruguay), striped (Korea, Taiwan, Japan), lattice (Bulgaria), steel and concrete Stobie poles (South Australia), white base (Ukraine, Romania) [7] | `pole` |
| Bollards | white and red flat (UK), wedge (France, Spain, Lithuania), yellow (Iceland), stones (Sri Lanka, Bhutan) [8] | `bollard` |
| Warning signs | yellow diamond in the Americas, Australia, New Zealand, Japan, Ireland and part of South-East Asia; red-edged triangle elsewhere, on yellow in Sweden, Finland, Poland, Greece, Iceland, Korea, Vietnam, Nigeria [9] | `signs.warning`, `ground` |
| Stop sign | word by country (ALTO, PARE, ARRÊT, DUR, BERHENTI...), hand symbol in Israel, red triangle in Japan [10] | `signs.stop` |
| Motorway signs | blue or green, by country [11] | `signs.motorway` |
| Plates | 520x110 mm in Europe, 300x150 mm in North America, 330x165 mm in Japan; yellow rear in the UK, yellow in the Netherlands, blue in China [12] | `cars.plates`, `plate` |
| Car colours | worldwide 34 % white, 22 % black, 17 % grey, 8 % silver, 7 % blue, 4 % red [13] | `cars.paint` |

\* from general knowledge, not checked against a source here.

## Estimated

No source was found that gives these by country, so they are informed estimates and easy to correct in the YAML: shares of roof types, roof pitch, wall colours, window sizes, storeys, share of balconies, tanks, chimneys, solar heaters and shops; plot fences; body-type mix, parking and traffic; pole height and spacing; lamp spacing; road width factors; shoulder type; road wear; the main-road (not motorway) sign colour; the animal on warning signs. The dash lengths of countries not named above are estimates too.

The GeoGuessr community pages [3, 4, 7, 8] are observations by players, not surveys. They describe what is typical of the pictures, which is what matters here.

## How a street is made

1. Road lines come from OpenStreetMap tiles, or offline from Natural Earth highways and the invented town plan.
2. Chunks of level 15 and deeper get ribbons that follow their own terrain mesh. The shader draws lines, patches, cracks, kerbs, crossings and lamp light from (across, along), so paint stays sharp at any distance.
3. Junctions are found geometrically. Edge lines stop there; the lesser road gets a stop line and a stop or give-way sign on the side of approach.
4. Furniture is placed by distance along the road, from a hash of the road, so neighbouring chunks agree.
5. Buildings are cut into right-angled wings, each with its own gable or hip roof. Windows, doors, shop fronts and wall patterns are drawn from the style table with depth parallax.

Direction signs name real towns from the bundled list with straight-line distances. Shop signs are strokes, never writing or brands.

## Sources

1. https://en.wikipedia.org/wiki/Left-_and_right-hand_traffic
2. https://en.wikipedia.org/wiki/Road_surface_marking
3. https://geotips.net/europe/
4. https://geotips.net/asia/
5. MUTCD 2003 part 3A, https://mutcd.fhwa.dot.gov/htm/2003r1r2/part3/part3a.htm
6. COST 331, https://www.vegagerdin.is/vefur2.nsf/Files/COST331/$file/331-en.pdf
7. https://geometas.com/metas/categories/poles
8. https://geometas.com/metas/categories/bollards
9. https://en.wikipedia.org/wiki/Warning_sign
10. https://en.wikipedia.org/wiki/Stop_sign
11. https://brilliantmaps.com/motorway-sign-colour/
12. https://en.wikipedia.org/wiki/Vehicle_registration_plate
13. BASF 2024 colour report via https://www.motor1.com/news/750586/most-popular-car-colours-global-basf/
