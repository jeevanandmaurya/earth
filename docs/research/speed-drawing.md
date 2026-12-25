# Speed: drawing

Nothing here was run. Gains are **estimates** from SPEED.md's Tokyo (135 ms) and Alps (61 ms) rows unless a source is linked. Ranked by gain per effort.

**First, split the 83 ms and 65 ms** (buildings against plants against props; repeat at half width: time that falls is pixel cost, the rest is geometry). `EXT_disjoint_timer_query_webgl2` does it in Chrome on this kind of machine ([survey](https://web3dsurvey.com/webgl2/extensions/EXT_disjoint_timer_query_webgl2)).

## Ranking

| # | what | expected | effort | risk to picture |
|---|---|---|---|---|
|1|Town before ground, near first|ground 32 → 15-20 ms in streets, less building overdraw|hours|none|
|2|Redraw a cascade only when needed|shadow 88 → 30-45 ms moving, ~0 still|1-2 days|slight lag of moving shadows|
|3|Cells inside each chunk, culled per cascade box and view|20-40 ms off town drawing|2-3 days|none if bounds are right|
|4|Cheap building shadow draw|10-25 % of shadow town time|hours|none|
|5|Scrolled static shadow cache|shadows → <5 ms while moving slowly|1 week|edges, wind|
|6|Building distance levels / shadow proxies|main 65 → 35 ms|3-5 days|popping|
|7|Set shared uniforms once, not per chunk|1-5 ms of processor time|hours|none|
|8|Ground shader near/far variants|ground -20-40 % at distance|2-3 days|seam between variants|
|9|Temporal upscaling|pixel passes about halved|3-5 days|softer, ghosting|
|10|Audit the translated HLSL|unknown|hours|fixes a likely flaw|
|11|Occlusion culling|large in street canyons only|1 week+|popping|
|12|Cached ground shading|ground → 5-10 ms|weeks|high|

Gains do not add: 2, 3, 5 overlap.

## Notes

**1. Order.** `render()` draws the ground first, then `pl.draw('main')`, so the long ground shader runs under every building. Draw the building meshes (`real`) before `planet.draw`; keep blended roads after it. Sort that list by distance (it comes in `planet.ready` order). The ground shader has no `discard` or `gl_FragDepth` and log depth is computed per vertex, so early depth rejection works ([what disables it](https://docs.nvidia.com/jetson/archives/r39.2.1/DeveloperGuide/SD/Graphics/GraphicsProgramming/OpenglEsProgrammingTips.html)). Ground chunks are already sorted near first. A ground depth pre-pass would only remove overdraw among hills and costs the vertex work again: try last, for the Alps.

**2. Schedule.** Store each cascade's matrix in *absolute* coordinates and rebuild the camera-relative `uShM` every frame. Redraw only when: the box centre moved more than a margin (enlarge the box to hold it), the sun turned more than ~0.1°, or chunks changed. While moving, refresh cascade 1 every 2nd and cascade 2 every 4th frame, never both in one frame. Source for the size of the win: Unreal's cache took shadow depth of three point lights from 14.89 to 0.9 ms ([docs](https://docs.unrealengine.com/4.26/BuildingWorlds/LightingAndShadows/LightMobility/DynamicLights); other light type, one scene, seen only as a search excerpt). Pitfall: trees sway; keep cascade 0 live, or freeze sway in cached ones. Average is good, the redraw frame is not: 3 helps that.

**3. Cells and culling.** Shadow lists are chosen by radius from the camera (`d - n.r > reach`), so a whole chunk (radius ≈ 0.78 × its size) is drawn into the 60 m cascade, including what lies behind. Test against the cascade's box instead, swept toward the sun. To make that bite, sort each building mesh's indices into e.g. 8×8 ground cells with a bounding box each, and draw visible ranges; merge neighbouring ranges. Same for far-tree instances. [`WEBGL_multi_draw`](https://web3dsurvey.com/webgl2/extensions/WEBGL_multi_draw) cuts call overhead: Chrome 86+, Safari 15+, not Firefox, so keep a `drawElements` loop. On D3D11 ANGLE runs it as a loop (forum report, unconfirmed), so it saves JavaScript and validation time, not GPU time. The base-vertex-base-instance variants are [still drafts](https://registry.khronos.org/webgl/extensions/WEBGL_multi_draw_instanced_base_vertex_base_instance/), behind a Chrome flag when last reported (2023); default support today not confirmed. Do not depend on them.

**4. Cheap casters.** Buildings cast with `P.bld`, the full facade program with an `if(uDepthOnly)` return; plants already have `deep`. Make a depth program for buildings (keeping the `discard` for leaves only, in a separate range, since `discard` costs depth optimisations for the whole program). Flat ground is thrown off screen in the vertex shader but still transformed: put it at the end of the index buffer and draw a shorter count. A position-only buffer for casters helps vertex fetch.

**5. Static cache.** Insomniac: keep static casters, scroll, draw only exposed edges and movers; ~70 % of static geometry not rendered ([slides](https://advances.realtimerendering.com/s2012/insomniac/Acton-CSM_Scrolling(Siggraph2012).pdf)). Scrolling must shift depth too (motion along the light). **D3D11 pitfall:** depth-stencil resources can only be [copied whole](https://learn.microsoft.com/en-us/windows/win32/api/d3d11/nf-d3d11-id3d11devicecontext-copysubresourceregion), so a shifted `blitFramebuffer` takes ANGLE's slow or shader path. Prefer a wrap-around (toroidal) map: `REPEAT` sampling with an offset, scissor to the exposed strips, fixed depth origin; no copy. Cached-static plus live movers needs one whole-map depth copy a frame.

**6. Distance levels.** Building meshes have one level. Beyond ~300 m: walls and roof only, no sills, rails, clutter or flat ground (the facade shader already averages windows when small). Cascades 1 and 2 can use that mesh. Built in the worker, so memory rises. Cross-fade by dither. Impostors come after this: a town block seen from a street has strong parallax. (A Fortnite case cited ~500k triangles saved by impostors; forum excerpt, unconfirmed.) Test index order too ([meshoptimizer](https://github.com/zeux/meshoptimizer): measure; no render figure confirmed).

**7. CPU.** `plants.js` calls `P.bld.use({...B, ...})` for every chunk: new object, every uniform (`uFac[96]`, matrices) and every texture rebound, times four passes. Call `use` once, then set only `uBase` and `uDoor`. A [UBO](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) for the frame's shared values helps further. No `getError`, `readPixels`, `get*Parameter` per frame: each can round-trip (same page); sheet baking calls `getParameter`, a source of hitches.

**8. Variants.** Chunks are instanced and sorted by distance: draw near ones with the full program, far ones with one compiled without stones, grain, humps, materials, ripples. Constant `#ifdef`s beat branches. Choose by chunk so no pixel loses detail it shows. Pitfalls: heavy programs can take ~0.5 s each to compile on D3D11 ([measured, another app](https://github.com/levy-street/world-of-claudecraft/pull/4172)); warm up with `KHR_parallel_shader_compile`; uniform branches cost little only if the compiler does not flatten them.

**9. Upscaling.** TAA and jitter exist. Render at 0.67 per side (44 % of pixels) and accumulate into a full-size history ([FSR 2 ratios](https://gpuopen.com/fsr2/), [talk](https://gpuopen.com/gdc-presentations/2023/GDC-2023-Temporal-Upscaling.pdf); AMD's costs do not transfer to WebGL). Needs a negative mip bias via `textureGrad`, and reprojection that copes with swaying plants. SPEED.md demands the same picture: compare stills before accepting. Checkerboard and variable-rate shading have no WebGL2 path. Clouds are already half size; dynamic resolution exists.

**10. HLSL audit** (`WEBGL_debug_shaders`, `getTranslatedShaderSource`). ANGLE treats a loop with a nested `continue`/`break`/`return` as [discontinuous](https://chromium.googlesource.com/angle/angle/+/main/src/compiler/translator/hlsl/ASTMetadataHLSL.cpp) and then picks [Lod0 texture calls](https://chromium.googlesource.com/angle/angle/+/main/src/compiler/translator/hlsl/OutputHLSL.cpp) inside it. `crag()` has `if(k<.05)continue;`, so on Windows its `texture(uNoise,…)` likely reads mip 0 at any distance (aliasing, cache misses). **Predicted from source, not observed.** Fix with `textureGrad`/`textureLod`. Also look for `[flatten]` and branches that became selects; compute gradients before branches ([D3D rule](https://learn.microsoft.com/en-us/windows/win32/direct3dhlsl/dx-graphics-hlsl-if)). The noise tile is small, so do not expect a large gain.

**11. Occlusion.** WebGL2 queries answer [only in a later task](https://developer.mozilla.org/docs/Web/API/WebGL2RenderingContext/getQueryParameter): use last frames' answers, never wait. Alternative without latency: rasterise a few hundred near building boxes into a tiny depth grid in JavaScript and test cells (my proposal, no source). Do after 3; gains nothing from above.

**12. Ground cache.** Bake view- and sun-independent colour, normal and roughness per chunk (or a clipmap) on the card, a few per frame; light per pixel. Far chunks first; field patterns and filtering by footprint are what make it hard. Ties to the GPU-ground work.

**Not worth doing for speed:** reversed float depth with [`EXT_clip_control`](https://registry.khronos.org/webgl/extensions/EXT_clip_control) (support differs by browser; `gl_FragDepth` is not used, so nothing to recover); batching the ground (already one instanced call).

**Later: WebGPU** brings compute culling, indirect draws and render bundles. It does not by itself make the ground shader or 14 M triangles cheaper (judgement, not measured). Do 1-7 first.
