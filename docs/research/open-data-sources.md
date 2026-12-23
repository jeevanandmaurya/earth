# Open data that could close the gap with Google Earth

Scouted 2026-12-23. Research only; 45 of 45 web calls used.

## How far to trust this file

- **[V]** = read today on the linked page, through a page reader that summarises (some copies were cached for a few days). Official page unless marked "third party".
- **[K]** = from my background knowledge, **not checked today**. Endpoints, zooms and licences marked [K] are leads. Open the licence page before shipping.
- **No tile was loaded and no CORS header was seen.** This machine's proxy blocks tile hosts, and no official page I read states a CORS policy. All CORS remarks are inference. Run the test in "Before you ship" in a real browser.
- Ground resolution at zoom z (256 px tiles) = 156,543 m x cos(latitude) / 2^z. At 45 degrees: z16 1.7 m, z18 0.42 m, z19 0.21 m, z20 0.11 m.
- Unless noted, schemes are Web Mercator (EPSG:3857) with XYZ tiles counted from the top left. **Watch the order**: some services use `{z}/{y}/{x}`.
- "Caching": CC BY, Etalab, OGL and dl-de licences allow storing copies, with credit. The service operator can still object to bulk download. Normal browser caching is the safe default.

## Two findings to act on first

1. **Mapterhorn publishes imagery as well as terrain, or is starting to.** Its attribution page links a separate list for imagery: <https://download.mapterhorn.com/imagery/attribution.json> [V that the page links it: <https://mapterhorn.com/attribution>]. I had no calls left to open it. If it is a merged open orthophoto set with one tile scheme, it could replace much of the per-country work in section 1. Check it before writing any provider code.
2. **The USGS tile cache is not 1 m imagery.** The source is mostly 1 m NAIP, but the service is only visible down to 1:9,028 [V], which is z16: about 1.8 m per pixel at 40 degrees north. The metadata lists levels to 23; do not take that as real detail.

---

## 1. Aerial imagery by country

### 1a. Best candidates (tiled, national, open licence, no key as far as I know)

| Country | Template | Detail | Licence and credit | Status |
|---|---|---|---|---|
| **Switzerland** | `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg` | 10 cm lowland, 25 cm Alps; z20 [K] | swisstopo open data, credit "swisstopo" [K] | Pattern, 3857, JPEG for swissimage [V: [XYZ docs](https://docs.geo.admin.ch/visualize-data/xyz.html)] |
| **Netherlands** | `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg` (25 cm: `Actueel_ortho25`) | 5-8 cm; z21 for HR, z19 for 25 cm [K] | CC BY 4.0, "Beeldmateriaal Nederland" [K for the current service] | JOSM lists the older 25 cm service as CC BY 4.0 with 3857 [V, third party, [link](https://josm.openstreetmap.de/wiki/Maps/Netherlands?version=9)]; that old host is probably retired |
| **France** | `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg` | 20 cm; z19 [K] | Licence Ouverte 2.0, "IGN" [K for this layer] | All [K]. IGN's old usage page now redirects to cartes.gouv.fr. I recall a per-IP request cap; find the current number |
| **Spain** | `https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg` | 15-25 cm; z19-20 | CC BY 4.0, "PNOA, scne.es" | All [K] |
| **Austria** | `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg` (note y before x) | 29 cm, 15 cm in some areas; 3857 [V: [basemap.at](https://basemap.at/en/category/products/basemap-at-orthofofo/)]; z19-20 [K] | CC BY 4.0, "basemap.at" [K] | Template [K]; [capabilities file](https://mapsneu.wien.gv.at/basemap/1.0.0/WMTSCapabilities.xml) found but not read |
| **USA** | `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}` (y before x) | z16 only (see above). Lower 48 from 2017-2021; Hawaii 2013; Puerto Rico 2018; Alaska mostly 10 m SPOT [V: [service JSON](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer?f=pjson)] | US government work, public domain [K]. Credit text in the service: "USDA, USGS The National Map: Orthoimagery" [V] | 256 px, 3857 [V]; `/tile/` path is the standard ArcGIS pattern [K] |
| **Japan** | `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg` | z18 nationwide [V, third party: [UN Smart Maps copy](https://source.coop/smartmaps/japan-seamlessphoto)] | GSI terms, credit GSI tiles; commercial use allowed [K] | Template [K]. The copy is one PMTiles file, but its page states no licence |

### 1b. Good imagery, but a key, a different projection or patchy cover

| Place | Lead | Catch |
|---|---|---|
| **New Zealand** | `https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api={key}` [K]; to 5-10 cm in towns, CC BY 4.0 [K] | Without registration: 1,000 tiles a minute and 1,000,000 a month. Developer access needs registration and allows reasonable use without a fixed cap. Free now, but charges may come [V: [terms](https://www.linz.govt.nz/node/5807)] |
| **Finland** | NLS WMTS `https://avoin-karttakuva.maanmittauslaitos.fi/avoin/wmts/1.0.0/ortokuva/default/WGS84_Pseudo-Mercator/{z}/{y}/{x}.jpg?api-key={key}`; 50 cm; CC BY 4.0 [K] | Free personal key |
| **Denmark** | Dataforsyningen `orto_foraar` WMTS/WMS, 10-12.5 cm; open with credit [K] | Free token; 3857 support to be checked |
| **Germany** | No open national service. By state, 20 cm: North Rhine-Westphalia WMTS `https://www.wmts.nrw.de/geobasis/wmts_nw_dop` (dl-de/zero); Bavaria `https://wmtsod1.bayernwolke.de/wmts/by_dop/smerc/{z}/{x}/{y}` (CC BY 4.0, 40 cm open level); others by WMS under dl-de/by [K] | Up to 16 separate integrations; some only in EPSG:25832 |
| **Estonia** | `https://tiles.maaamet.ee/tm/tms/1.0.0/foto@GMC/{z}/{x}/{-y}.png`, open licence with credit [K] | y counted from the bottom |
| **Czechia** | CUZK `https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/{z}/{y}/{x}`, 12.5-20 cm, CC BY 4.0 [K] | Host changed in recent years |
| **Poland** | Geoportal WMTS `mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/HighResolution`, to 5-25 cm, free for any use [K] | No 3857 tile grid as I recall: use WMS or reproject |
| **Belgium** | Flanders `https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts` (grid `GoogleMapsVL`), open licence; Wallonia and Brussels have own services [K] | Three regions, three licences |
| **Portugal** | DGT orthophotos 2018, 25 cm, CC BY 4.0, WMS/WMTS [K] | Slow in my recollection; check |
| **Luxembourg, Slovakia, Slovenia** | National orthophotos, CC0 or CC BY 4.0 [K] | Small area, cheap extras |
| **Latvia, Lithuania** | National WMS, open or partly open [K, low confidence] | Read licence first |
| **Sweden** | Lantmateriet has view services ([product page](https://www.lantmateriet.se/en/geodata/geodata-products/product-list/orthophoto-viewing-service-annual/), found, not read) | Recent opening under EU high-value data rules is likely; account probably needed [K] |
| **Australia** | New South Wales `https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/{z}/{y}/{x}`; Tasmania theLIST; Queensland; ACT. Mostly CC BY [K] | State by state; Victoria and Western Australia not openly licensed as I recall |
| **Canada** | No open national high-resolution service. Quebec, some provinces and many cities [K] | Patchwork |
| **USA below 1.8 m** | [USGSNAIPImagery ImageServer](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) `exportImage` (found, not read) | Rendered on demand: slow and unfair to hammer. Better: own PMTiles of chosen cities from NAIP files. State programmes (15-30 cm) vary |
| **OpenAerialMap** | Per-image tiles `https://tiles.openaerialmap.org/{user}/{scene}/{image}/{z}/{x}/{y}`; CC BY 4.0; some to 2-5 cm [K] | Isolated patches, varied quality; good for disaster areas and parts of Africa |

### 1c. Not usable, or no open source known [all K]

- **Norway**: Norge i bilder is excellent, but access is by agreement. [Catalogue entry](https://data.norge.no/en/data-services/cdba40c2-41e3-3d97-9357-209eb2555743) found, not read.
- **UK**: no open national orthophoto. The Environment Agency has patchy downloads under OGL.
- **Ireland**: national imagery not open for reuse. **Italy**: national service has restrictive or unclear terms; some regions are open.
- **Taiwan**: NLSC tiles exist (`https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}`); reuse terms need a careful read.
- **Brazil, India, most of Africa, Asia and Latin America**: no national open sub-metre tiles. India's Bhuvan is not openly licensed. Some Brazilian cities are open. **South Africa** has 25-50 cm state photography, but the public tiles are run for OSM mapping.
- **Do not use**: Esri World Imagery, Bing, Mapbox, Maxar/Vantor or Google raster tiles as a default. All are proprietary. Permission to trace for OSM is **not** permission to display.

---

## 2. Global imagery better than Sentinel-2 2016

| Source | What | Access | Licence | Verdict |
|---|---|---|---|---|
| **ESA WorldCover yearly composites** | Sentinel-2 median, 2020 and 2021, B02/B03/B04/B08 at ~10 m, plus SWIR, NDVI and Sentinel-1 [V: [AWS registry](https://registry.opendata.aws/esa-worldcover-vito-composites/)] | COGs in WGS84, 1x1 degree files, `s3://esa-worldcover-s2/`, no account [V] | CC BY 4.0 [V] | **Best legal replacement.** Needs a one-off conversion to 3857 PMTiles and hosting. Same 10 m: gains colour, freshness and an infrared band |
| **Copernicus quarterly mosaics** | Sentinel-2, 10 m, B02/B03/B04/B08, quarterly from 2020 [V: [STAC](https://stac.dataspace.copernicus.eu/v1/collections/sentinel-2-global-mosaics)] | COG; S3 credentials or login needed [V], so no direct browser use | STAC says "other" and points to the Sentinel legal notice [V]. That notice allows free commercial use with credit [K] | **Best for seasons.** Offline build: four mosaics a year |
| **EOX cloudless, later years** | Newer, cleaner mosaics | `tiles.maps.eox.at` | CC BY-NC-SA 4.0, or a paid EOX licence for commercial use [V: [licence](https://cloudless.eox.at/documentation/license)]. The page does not split by year; 2016 as CC BY 4.0 is from the brief | **Do not use** in a project others may use commercially |
| **HLS through GIBS** | 30 m Landsat/Sentinel, near-daily; layers such as `HLS_S30_Nadir_BRDF_Adjusted_Reflectance` at z12 [K] | See section 6 | Open, credit NASA [K] | Coarser and cloudy; good for a "this week" view |
| **Landsat mosaics** | 15-30 m | Various | Public domain [K] | Only for history |

No open global source is sharper than 10 m [K]. Upscaling can invent texture, not facts.

---

## 3. Terrain

### Mapterhorn: the one to adopt
- Files are PMTiles, read by the browser with HTTP range requests; no tile server. `https://download.mapterhorn.com/{name}.pmtiles`, where `name` is `planet` for z <= 12 and `6-{x>>(z-6)}-{y>>(z-6)}` above that. [V, third party: [MIERUNE tutorial](https://dev.to/mierune/building-a-3d-map-application-using-mapterhorn-terrain-data-elo)]
- Mirror with the same naming: `https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/mapterhorn/mapterhorn/{name}.pmtiles` [V: [Source Cooperative](https://source.coop/mapterhorn/mapterhorn)]
- Terrarium encoding, 512 px, WebP [V]. The project already decodes Terrarium from AWS Terrain Tiles; WebP must be decoded **losslessly and without colour management**.
- Global base Copernicus GLO-30. swissALTI3D at 0.5 m; Japan at 1, 5 and 10 m since December 2025; other European lidar where open [V, third party].
- Credit "(c) Mapterhorn" linked to its attribution page [V]. Licences differ by source: read <https://download.mapterhorn.com/attribution.json> (not opened).
- **Limits**: no usage policy found. High-zoom files exist only where fine data exists, so a missing file must fall back to the parent tile.
- **CORS**: the tutorial reads the files from a web page, which implies CORS works. Inference.

### Others [K unless marked]
| Source | Detail | Licence | Use |
|---|---|---|---|
| USGS 3DEP | 1 m where lidar exists, 10 m elsewhere | Public domain | Check whether Mapterhorn holds the 1 m data |
| AHN (Netherlands) | 0.5 m, includes a surface model | Open | Surface model gives trees and roofs |
| IGN LiDAR HD (France), UK Environment Agency lidar (OGL), Nordic, Spanish and German state lidar | 0.5-2 m | Mostly open with credit | Through Mapterhorn rather than one by one |
| Copernicus GLO-30 | 30 m, **surface** model: includes trees and buildings | Free, set credit text | Already the Mapterhorn base |
| FABDEM | GLO-30 with trees and buildings removed | **CC BY-NC-SA: not usable commercially** | Avoid |

---

## 4. Buildings and cities in 3D

### Footprints with heights
| Source | Content | Licence | Notes |
|---|---|---|---|
| **Overture buildings** | Merges OSM, Microsoft, Google and others; over 2 billion; height on a minority | ODbL [K] | Monthly GeoParquet and PMTiles [K]. PMTiles host is a beta: mirror it. Fills Africa, South Asia and Latin America, where OSM is thin |
| Microsoft footprints | Over 1 billion, some heights | ODbL [K] | Already in Overture |
| Google Open Buildings | 1.8 billion in the Global South; separate 2.5D height raster | CC BY 4.0 or ODbL [K] | Height raster is useful |
| GlobalBuildingAtlas (TUM) | Near-global with modelled heights | Parts may be non-commercial [K] | Check before use |

ODbL is fine for commercial use, but a **derived database** must be shared alike. Rendered pictures need only credit.

### Models
| Place | Endpoint | Detail | Licence | Status |
|---|---|---|---|---|
| **Switzerland** | Buildings `https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json`; **trees** `https://3d.geo.admin.ch/ch.swisstopo.vegetation.3d/v1/tileset.json`; bridges and cable cars `https://3d.geo.admin.ch/ch.swisstopo.swisstlm3d.3d/v1/tileset.json` | Real roofs, whole country; B3DM example shown for buildings | swisstopo open data [K] | URLs [V: [docs](https://docs.geo.admin.ch/visualize-data/3d-tiles.html)]. Textures and height reference not stated |
| **Netherlands 3DBAG** | 3D Tiles by release: `https://data.3dbag.nl/{version}/cesium3dtiles/lod22/tileset.json` [K]. Also `3dbag-lod13.pmtiles`, ~1.2 GB, 10.8 million buildings [V] | LoD 2.2 roofs, no textures | CC BY 4.0, credit TU Delft and 3DGI [V, third party: [mirror](https://source.coop/cholmes/portolan-nl/tudelft/3dbag/llms.txt)] | PDOK also has a [3D service](https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections) (found, not read) |
| **Japan PLATEAU** | 3D Tiles per city; list from the project's catalogue [K]. Ortho: `https://gic-plateau.s3.ap-northeast-1.amazonaws.com/2020/ortho/tiles/{z}/{x}/{y}.png` [V] | LoD1-2, some with **photo textures** [K]; ortho mostly 40 cm [V] | CC BY 4.0 among the choices [V, third party: [OSM wiki](https://wiki.openstreetmap.org/wiki/JA:MLIT_PLATEAU/tiles_official)] | Best open textured cities at scale |
| **New York** | CityGML and multipatch, LoD1-2 | ~1 million buildings | Open data [K] | Convert offline |
| **German states** | LoD2 CityGML, nearly whole country | Roof shapes | dl-de/by, dl-de/zero or CC BY [K] | Convert offline; large gain per effort |
| Others | Flanders, Luxembourg, Estonia, Poland, Vienna, Zurich, Singapore | LoD1-2 | Mostly open [K] | Later |

### Open photogrammetry meshes (what Google does) [all K]
- **Helsinki** 3D reality mesh, CC BY 4.0. **Berlin**, **Hamburg**, **Luxembourg** and some Dutch and Swiss cities have also published meshes under open licences.
- They are tens to hundreds of GB each, often in OBJ, OSGB or SLPK. Each needs conversion to 3D Tiles, hosting and height alignment.
- Realistic total: perhaps ten to thirty cities, against Google's thousands.

---

## 5. Land cover and vegetation

| Source | Detail | Access | Licence | Use |
|---|---|---|---|---|
| **Meta/WRI canopy height v2** | Global, from high-resolution Vantor imagery [V]; 1 m [K] | `s3://dataforgood-fb-data/forests/v2/global/dinov3_global_chm_v2_ml3/`, us-east-1, no account; GeoTIFF [V: [registry](https://registry.opendata.aws/dataforgood-fb-forestsv2/)] | CC BY 4.0, cite Meta and WRI 2026 [V] | Put trees where they stand, at the right height. Source imagery credited to 2016, so recent felling is missing. Large files: pre-process to small tiles |
| **ESA WorldCover map** | 11 classes, 10 m, 2020 and 2021 [K] | COGs on AWS, no account [K] | CC BY 4.0 [K for the map; V for the composites] | Ground material and plant choice where OSM is empty |
| **Swiss vegetation tiles** | Individual trees as 3D Tiles | Section 4 | Open | Ready-made |
| Crop maps | USDA Cropland Data Layer (30 m, yearly, public domain); EUCROPMAP (10 m, single years) [K] | Download | Open [K] | Right crop colours and rows by field |
| City tree inventories | New York, Paris, Berlin, London, Amsterdam and many others: species and position [K] | Per-city files | Mostly open [K] | Street trees by species; high charm, low cost |

---

## 6. Live and dynamic layers

**NASA GIBS** template [V: [access basics](https://nasa-gibs.github.io/gibs-api-docs/access-basics)]:
`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{Layer}/default/{Time}/{TileMatrixSet}/{z}/{y}/{x}.{ext}` (row before column)

That page shows no key in its URLs. It says nothing on limits, CORS or credit. I know it as keyless and widely used from browsers [K].

| Layer | Id and grid [all K: confirm in GetCapabilities] | Rhythm |
|---|---|---|
| Americas and Pacific clouds | `GOES-East_ABI_GeoColor`, `GOES-West_ABI_GeoColor`, Level7 | 10 minutes, under an hour late |
| East Asia and Australia clouds | `Himawari_AHI_Band13_Clean_Infrared`, Level6 | 10 minutes |
| Whole Earth by day | `VIIRS_SNPP_CorrectedReflectance_TrueColor` (also NOAA20), Level9 (~250 m) | Daily |
| Snow | `MODIS_Terra_NDSI_Snow_Cover`, Level8 | Daily |
| Sea ice | AMSR2 concentration layers | Daily |
| Fire | VIIRS 375 m thermal anomalies; or NASA FIRMS (free key) | Hours |

- **Gap**: Europe, Africa and the Indian Ocean need EUMETSAT (`view.eumetsat.int` WMS); terms vary by product and age [K].
- **Trap**: these pictures contain ground and sunlight. For 3D clouds, use infrared or brightness as a **cloud mask** that drives the project's own clouds.
- One merged cloud mask per hour, built server-side, would be lighter than live WMTS from every phone.

---

## 7. Google Photorealistic 3D Tiles

**Verified** on Google's [policies](https://developers.google.com/maps/documentation/tile/policies?authuser=1) and [usage](https://developers.google.com/maps/documentation/tile/usage_limits?hl=en) pages:
- No pre-fetching or storing beyond the response's cache headers; no offline use, image analysis or geodata extraction.
- Own 3D objects may be overlaid, but must not be traced or derived from the tiles.
- Google Maps logo or text and the per-tile credits must stay visible and separate from other credits.
- Billing is per **root tileset request**; tiles after that are free for up to three hours. Default limits: 10,000 root requests a day and 12,000 renderer requests a minute, per project.
- Customers with EEA billing addresses fall under separate terms and may get different functions.

**Not verified [K]**: about 6 US dollars per 1,000 root requests after a free monthly 1,000 in the Enterprise tier; and that 3D Tiles are withheld from EEA billing accounts since mid-2025. If so, many European users could not use it at all.

**Users adding their own key**: technically simple, and the pages I read neither allow nor forbid it. My reading: it is plausible if the key stays in the user's browser, all display rules are met and the feature is off by default. Each user needs a billing account, and the key is visible to page scripts. **Get a legal reading of the full agreement first.** Never ship a shared project key.

It also works against the project's identity: Google's mesh replaces the terrain, buildings, trees and light that the definition of Earth generates.

---

## 8. Shortlist: ten changes by visual gain

| # | Change | Why | Coverage | Effort | Risk |
|---|---|---|---|---|---|
| 1 | **Imagery provider table** with regional bounds, max zoom, tile order and credit. Start with CH, NL, FR, ES, AT, JP, then US to z16. **Open the Mapterhorn imagery list first** | 10 m to 0.1-0.3 m: the largest jump available | About 7 countries, then ~15 more | Medium | CORS and limits untested; most endpoints [K] |
| 2 | **Mapterhorn terrain** in place of AWS Terrain Tiles | Real cliffs, gullies, dykes and road cuts; lights procedural detail correctly | Global 30 m; far finer in much of Europe and Japan | Low-medium (PMTiles reader, WebP, parent fallback) | No stated service policy; plan a mirror |
| 3 | **Seam and colour matching** between providers and the 10 m base; soften baked shadows | Without it, #1 looks like a patchwork | Wherever #1 applies | Medium-high | Taste and GPU cost; terrain shader is already at 16 samplers |
| 4 | **Open 3D cities as 3D Tiles**: Switzerland, Netherlands, PLATEAU | Real roofs and skylines; some real facades | 2 countries, many Japanese cities | High (3D Tiles loader, height reference, hiding duplicate OSM buildings) | Phone memory |
| 5 | **Trees from measured canopy height** | Woods, hedges and parks where they really are. Google's trees are blobs up close | Global | Medium-high (pre-process and host) | Data volume; 2016-era source |
| 6 | **Live cloud mask** driving own 3D clouds | The planet looks alive from space; strong first impression | Americas, Asia-Pacific first | Medium | Europe and Africa need EUMETSAT |
| 7 | **Overture buildings** where OSM is thin | Towns appear where there is now empty ground | Africa, South Asia, Latin America | Medium | ODbL duties; many heights are guesses |
| 8 | **New global 10 m base** from WorldCover 2021, then **four seasons** from Copernicus quarterly mosaics | Better colour everywhere, and real seasons | Global | Medium-high (batch job, large hosting) | Storage cost |
| 9 | **WorldCover classes and crop maps** steering ground material and plants | Close-up ground is right where OSM is empty | Global; crops in US and EU | Low-medium | 10 m edges look blocky unless blended |
| 10 | **Showcase cities** with open photo meshes (Helsinki first) plus city tree inventories | Direct answer to Google in a few places | A handful of cities | High per city | Hosting; licences still to read |

**Order of work**: test CORS and read the Mapterhorn imagery list (hours); then 2, 1 and 3 together; then 6; then 5 and 4.

## 9. Honest assessment

**Where an open project can beat Google Earth**
- **Ground level and close range outside photo-mesh cities.** Google stretches a flat photo over smooth terrain. Real lidar height plus generated grass, rock, trees and road surfaces can look better there.
- **Light, weather, season and time.** Google's light is baked in. Here sun, clouds, snow, tide and crops can move.
- **Photo sharpness in open-data countries.** Dutch and Swiss imagery at 5-10 cm should equal or beat Google's in many places. Not compared side by side.
- **Real trees, and openness**: anyone can change it, and with openly licensed data can use it commercially.

**Where it cannot**
- **Photogrammetry of thousands of cities.** No open equivalent exists. Generated facades can be believable, not faithful.
- **Sub-metre imagery worldwide.** Most of Africa, Asia and Latin America stays at 10 m, as do Canada and the UK in large part.
- **Even quality and uptime.** This will be a patchwork of public services without guarantees.
- **Street View** and business data.

**A claim that can be defended**: "more alive and more detailed on the ground than Google Earth, and as sharp in countries with open data." **One that cannot**: "better than Google Earth everywhere."

## 10. Before you ship

1. **CORS test**, in a real browser console on the project's own origin, for every host:
   `const r = await fetch(url, {mode:'cors'}); console.log(r.status, r.headers.get('content-type'), (await createImageBitmap(await r.blob())).width)`
   An exception usually means CORS is missing; WebGL then cannot use the tile. For PMTiles, also test a `Range: bytes=0-16383` request.
2. **Read the licence page** for every row marked [K] and record link and date next to the provider entry.
3. **Credits**: show those of the providers now in view, as the map moves. The full list goes on a separate page.
4. **Be a good guest**: cap parallel requests, honour cache headers, back off on 429 and 503, no bulk pre-loading, and one switch to turn a provider off.
5. **Heavy use**: swisstopo counts web apps with about 20,000 users a day as fair use, asks larger users to get in touch, and may block abuse [V: [terms](https://www.geo.admin.ch/en/general-terms-of-use-fsdi)]. Expect similar elsewhere.
6. **Keys**: a key shipped in open-source browser code is public. Prefer keyless services; otherwise let users enter their own.
7. **Height reference**: 3D Tiles usually use ellipsoid heights, Terrarium tiles sea-level heights. In Switzerland the gap is about 50 m [K].
