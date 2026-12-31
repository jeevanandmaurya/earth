# Sky, water and light: what makes them local

Same sun, different place. What changes is what the light passes through: haze, cloud, water. Each is now a set of nodes with a
`where` (ellipse, latitude band that follows the sun, Koppen climate, land or sea, months or season). `web/src/local.js` turns them
into 1 degree grids for the month. Weather itself stays a pure function of place and time.

## Haze (`data/atmosphere/haze.yaml`)

| Place | Optical depth, 500 nm | Particles (Angstrom exponent) |
|---|---|---|
| Mauna Loa, 3.4 km up | 0.020 a year | 1.5 |
| Lanai, open Pacific | 0.08 a year | 0.71 |
| Goddard, eastern US | 0.23 a year, 0.48 July | 1.64 |
| Banizoumbou, Niger | 0.48 a year, 0.76 April | 0.19 a year, 0.09 April: coarse dust |
| Mongu, Zambia | 0.60 September | 1.80: smoke |
| Alta Floresta, Amazon | 1.48 September | 1.66: smoke |

All from [AERONET, Holben et al. 2001](https://corpora.tika.apache.org/base/docs/govdocs1/209/209519.pdf). Tests hold the lookup to
within a factor of 1.4 of five of these. Visibility follows the Koschmieder relation V = 3.9 / extinction, and pristine deserts reach
0.01 per km ([National Academies 1993](https://www.nationalacademies.org/read/2097/chapter/6)).
Estimated: plume outlines, every place not in the table, single scattering, scale heights. `clear_day: 0.5` is a choice, not a
measurement: pictures are taken on clearer days than the mean.

## Clouds (`data/atmosphere/clouds.yaml`)

- Stratocumulus covers about 23% of the ocean and 12% of land. The subtropical decks exceed 40% and reach about 60% in the annual
  mean, are thickest in cover when the layer below is 0.5 to 1 km deep, are 200 to 300 m thick there, and peak in spring or early
  summer in the south; cells are about 30 km across, power-law scales run 5 to 100 km
  ([Wood 2012](https://atmos.washington.edu/~robwood/papers/reviews/sc_review_revised_single.pdf)).
- Sky covered when present: small cumulus 34%, large cumulus 45%, stratocumulus 75%, fair-weather stratus 81%
  ([Norris 1998](https://ftp.soest.hawaii.edu/kelvin/OCN665/papers/Norris1998a.pdf)).

Estimated from general climatology, not from a cited table: `cover` biases, base and top heights other than the decks', fog
shares, `streets`, and region outlines. A heap field also grows over land in the afternoon and fades at night.

## Water (`data/hydrosphere/seas.yaml`)

Loss of daylight per metre, measured, from a reprint of [Jerlov's table](https://apps.dtic.mil/sti/tr/pdf/AD1012965.pdf):

| Type | 675 nm | 550 nm | 450 nm | Where used |
|---|---|---|---|---|
| I | 0.42 | 0.063 | 0.019 | gyres |
| II | 0.465 | 0.089 | 0.068 | open sea |
| III | 0.52 | 0.120 | 0.136 | blooms, upwelling |
| 1C | 0.51 | 0.120 | 0.250 | clear coast |
| 5C | 0.65 | 0.300 | 0.560 | North Sea, Baltic |
| 9C | 0.92 | 0.580 | about 1.4 | river plumes; the reprint is hard to read here, so uncertain |

The upwelling colour (`glow`) and the map of types are estimates.

Mean monthly wave height peaks at 5.4 m in the Southern Ocean (August), 5.2 m in the North Atlantic (January; 2.5 m in summer) and
about 5 m in the Arabian Sea monsoon ([Young 1999](https://data-ww3.ifremer.fr/BIB/Young_IJC1999.pdf)). Other belts are estimates.
Whitecap cover (Monahan and O'Muircheartaigh), glint width (Cox and Munk) and Hs = 0.0246 U^2 are standard formulas used from
memory; their papers were not opened for this work.

## Night (`data/atmosphere/night_sky.yaml`)

Airglow: green line at 557.7 nm, about 90 km up, about 250 rayleigh; red 630 nm at 250 to 300 km, about 60 rayleigh
([Leinert et al. 1998](https://aas.aanda.org/articles/aas/full/1998/01/ds1449/node6.html)). Aurora oval, pole and heights are
general knowledge, unsourced here; which nights are lively is a hash of the date, not space weather. Brightness is stretched for the eye.

## Rendering choices

- Clouds: march through the slab that clouds near the ray really occupy, three scattering orders with a two-lobed phase function
  (ideas: [Schneider 2015](https://www.advances.realtimerendering.com/s2015/The%20Real-time%20Volumetric%20Cloudscapes%20of%20Horizon%20-%20Zero%20Dawn%20-%20ARTR.pdf),
  [Hillaire 2016](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016_pbs_frostbite_sky_clouds.pdf); titles known, not read in full).
  Above 110 to 320 km the march fades into a shaded relief map, which cannot show stepping patterns.
- Temporal anti-aliasing: jitter, reprojection by the camera's own movement in doubles, variance clipping, history length per pixel
  (background: [Yang et al. 2020](https://research.nvidia.com/labs/rtr/publication/yang2020survey)). Clouds have a history of their own.
- Tone: own curve in the family of AgX and filmic: log exposure, soft toe and shoulder, colours pale as they burn out.

## Clouds and air as drawn since 2026-12-31

- **One cloud for all heights.** The same volume is walked through from orbit and from the ground (`cloudAt` in `shaders/weather.js`): noise of eight sizes from 640 km to 170 m, each turned its own way so that repeats do not line up. Sizes finer than a pixel are left out and their share goes into softer edges. Before, clouds above 110 km were a painted sheet with invented slopes.
- **Kinds.** Loose air makes heaps; layered air makes a deck of cells (closed when the cover is high, rings when it breaks up); where the layer is deeper than 4 to 7.5 km a few towers rise through it and spread an ice shield at the top. What a place has comes from the monthly cloud facts, as before.
- **Air colours.** Loss per km is now the loss at each wavelength weighted with the sun's spectrum and the eye (sRGB), worked out from the Rayleigh law and a coarse table of the ozone (Chappuis) band: Rayleigh .00627 .01201 .02858; ozone 4.9 : 3.1 : 0. The old numbers were those of single wavelengths (680, 550, 440 nm); they put ozone's loss into the green and turned horizons violet. The ozone table is from memory, to a few per cent: estimated.
- **Estimated, not measured:** mean loss of a cloud seen from afar (.15 of a solid heap), weights of the noise sizes, share of towers (.13 of the cover), film contrast and exposure from space.
- **Compared by eye with** astronaut photographs: "Long, Tall Shadows" (ISS060-E-71360), "Crepuscular Rays and Cumulonimbus Clouds", "Anvil on the Horizon" (NASA Earth Observatory).
- **Still weak:** the inside of thick, closed decks is nearly one white seen from above; storm anvils are rare and small; no lightning.
