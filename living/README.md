# Living Desk · cooperative transfers

Open the repository's **root** `index.html` on a static server. The existing Babylon.js scene runs the relay alongside regular patrols and station visits. Runtime dependencies are the same Babylon.js engine and GLB loader already used by the dashboard. All scores are synthetic. Oracle retains sole financial authority. Presentation has no path to trade, sign, send orders or call a model.

## Try it

- **Team relay** starts a high-strength momentum simulation and a separate risk alert. The camera follows the momentum chain. Ruby, Diamond, Emerald and Amethyst pass one event through three hops. The risk event can run concurrently while its own operators and stations are available.
- **Sim Momentum** chooses a short or full relay based on the generated score. **Sim Risk Alert** updates the risk panel immediately. **Auto** periodically requests team, scenario and momentum work while the queue is empty. Disabling it leaves ordinary patrols running.
- **Track relay** frames the action. **Overview**, station picking and the roster return control to the viewer. Tap an expanding plot to hold its layers for up to three seconds. Tap again to release. The amber bars highlight simulated levels of 75 or higher. The scenario band shows recent sample-to-sample variation. It is illustrative and has no forecasting model behind it.
- **Cancel** stops the queue and returns undocked signals to their actual source ports. A late stop after measured dock contact ends at the receiving station. **Less motion** follows the initial OS preference and switches to immediate text summaries, with patrols and automatic relays suspended. Manual camera controls remain available.

## Integration and ownership

The dependency commit stages unchanged runtime and test files from #6 at `1ecdad8`, #7 at `84a2dd2` and #9 at `9db0d96`. No source branch merges. The standalone labs and their READMEs stay with the source contributions. Compare these snapshots again if those PRs change before review. No changes to the calibration work in #8.

The bus validates simulation envelopes, updates station samples immediately and remembers the last 1,024 IDs. One coordinator accepts up to eight jobs and grants two disjoint leases with a 22 s deadline per hop and 90 s job expiry. Risk wins queued ties against other types. Ordinary visits finish hand contact before reassignment. A queued event retains its original ID, source samples, findings and a station/port record. Each lease checks out one of two reusable visuals. The ordinary station marker is hidden while reserved. Intermediate signals are stored logically between leases and displayed again at the same dock for a fresh pickup. No durable storage or reconnect replay is implied.

The handoff core uses the lease token internally. The presentation keeps the original event ID on the visual and in the job, log and final local receipt. The coordinator records pickup and reconciled station custody. During a hop the handoff core and visual track the current holder or flight. Wrist transforms are solved after gait and read in world space. Pickup, release and dock checks use a 3.5 cm tolerance. GPT's contact state machine at `1824413` adds readiness and a stricter 3.5 cm measured catch gate to Noel's relay. Palm measurements use a transformed socket on the live right hand. They do not measure surface contact against skin triangles. A miss, prolonged frame gap or cancellation keeps the lease through a return animation. Hiding the page and enabling reduced motion reconcile immediately. A frame gap over 600 ms cancels outstanding presentations as a batch. The receipt is a bounded, in-memory UI summary. It has no execution callback.

## Rig and performance constraints

Existing two-bone IK, planted feet and procedural acceleration drive the scene. Faster travel uses the same gait with increased speed, lean and arm swing. Separation and steering use body and pedestal radii on a flat deck. They do not guarantee collision-free limbs, crossing trajectories or paths in every crowd. The flight is a deterministic arc to a prepared receiver. The default rigs use head and visor motion.

## Prepared character rigs

**Cinema** tracks a moving handoff or the selected operator. **Wardrobe** queues the selected look until the operator is clear of contact. Role, personality and event IDs stay with the operator. The tab caches up to four catalog files. Reloading restores the host defaults. **Load GLB** also accepts a local, self-contained file up to 64 MiB. A worker runs validation on HTTP(S) where available. Parsing into the Babylon scene still uses the rendering thread.

The public checkout needs no character download. An access-controlled host can set `window.deskLooks` to an array of `[key, character, costume, sameOriginGlbPath, optionalPortraitPath]` and `window.deskDefaults` to a map of operator IDs to keys before the main scene script. Restrict the whole origin including static files and portraits. Keep the manifest, binaries, private URLs, footage and derived maps outside this repository and public test artifacts. Remove these globals to restore the original operators.

The dashboard recognizes the built-in profile and two extended profiles that share its 15 control joints. The optional `window.DeskMaterials.apply({scene,asset,operator})` hook runs before activating a local asset. It must finish before the previous model is disposed. The material reconstruction module is still outstanding. An incompatible GLB stays in preview. The separate importer from `cc0677b` previews local GLB or FBX and exports GLB. Conversion alone does not confer compatibility.

### Offline preparation for developers

Use Node 22+, Three 0.170.0, meshoptimizer 1.3.0 and sharp 0.35.6 in a private build directory. The adapter accepts static, single-skin exports with one mesh, indexed triangles, four weights per vertex and the expected pelvis, head, arm, finger and leg names. Run `node tools/prepare-rig.cjs source.glb diffuse-directory destination.glb`. Optional `maps.json` entries in the diffuse directory map a material name to a local `file` and RGB `tint`. Existing output files are protected.

The adapter checks the upright bind pose and tries conjugated rotations for reversed exports. It normalizes scale and limb directions, rebases skin weights onto the source joints under the desk control chain and reduces geometry and diffuse maps. It preserves source positions through simplification and places the rest corrections in the inverse bind matrices. Source clips, morph targets, complex shaders and equipment dynamics still need separate handling. Alpha masks are opt-in. Detailed profiles use joint-driven finger curl, gaze and blinks where supported. The prior lightweight profiles have grouped finger motion. Task motion is procedural with quaternion blending. The offline PSKX route below shares this compiler. Browser import remains GLB and FBX.

The dashboard substeps pose updates at up to 50 ms per step, renders once per frame and polls queued work every 180 ms. Each lane reuses a nine-point trail, two plot textures and one signal. Quality steps down when the recent p95 exceeds 43 ms. Manual quality selection disables adaptation for the session.

## Validation

Run from the repository root.

```sh
node --test tests/*.test.cjs */tests/*.test.cjs rig-lab/motion-inspector/tests/*.test.cjs
node tests/desk-browser.cjs
```

The second command uses optional Playwright and Chromium with WebGL. Set `CHROMIUM_PATH` for an installed binary, `BABYLON_DIR` for cached CDN scripts and `DESK_EVIDENCE` for a capture directory. The probe wraps the dashboard factory only in the browser test. It checks measured contact, station sequence, exclusive use, displaced-hand failure, cancellation before and after contact, timeout, background recovery, touch controls, chart hold, burst limits and reduced motion.

The workflow uses Playwright 1.56.1 on Ubuntu 24.04 and Babylon 9.40.0. The importer test (`node tests/importer-browser.cjs`) also uses Three 0.170.0. It checks an animated GLB round trip, rejects truncated input and converts a synthetic FBX triangle. On a private machine, setting `DESK_STATIC_DIR` to a fully assembled static build runs the same dashboard tests against the prepared roster. The private mode refuses to run under GitHub Actions.

### Prepared roster results

These are single-run measurements from headless Chromium, software WebGL and adaptive quality with screenshot capture. Two simultaneous tasks completed on each layout with zero recoveries. The first retained one ID across three hops. The default test lineup used 363, 348, 27 and 27 joints respectively.

| Viewport | Frames | Mean FPS | Frame p95 | Peak JS heap | Task time | Final quality |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 390 × 844 touch emulation | 293 | 13.4 | 105 ms | 86.7 MiB | 21.97 s | Low |
| 1200 × 760 | 170 | 8.1 | 173.5 ms | 89.4 MiB | 21.02 s | Low |

No physical iPhone or GPU profiling was available. These frame times warrant further optimization. A fixed-step recording is useful for pose review only.

### Earlier built-in rig baseline

Headless Chromium with software WebGL, cached Babylon scripts and a 1× device scale. Each row covers the active portion of a Team relay with screenshots enabled. FPS uses total frames divided by summed engine frame intervals. Heap is peak observed JS heap, excluding GPU memory. Latency covers enqueue through the final three-hop dock. The on-screen HUD instead shows rolling values.

| Viewport | Frames | Mean FPS | Frame p95 | Peak JS heap | Task time | Final quality |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 390 × 844 touch emulation | 697 | 38.6 | 31.8 ms | 90.4 MiB | 18.03 s | Mobile |
| 1200 × 760 | 456 | 25.2 | 56.6 ms | 85.0 MiB | 18.06 s | Low |

Both jobs completed in each run. The minimum sampled root separation exceeded 1.60 m and the maximum measured catch error was below 1 mm in these prepared stances. These are single-run observations. Physical iPhone Safari, workstation GPU performance, thermal behavior, long-session memory growth remain unverified. The desktop result fell short of 30 FPS.

| Layout | Two concurrent tasks | Catch absorption | Chart expansion |
| --- | --- | --- | --- |
| Desktop | [Throw](evidence/1200-throw.jpg) | [Catch](evidence/1200-catch.jpg) | [Inspect](evidence/1200-inspect.jpg) |
| Portrait | [Throw](evidence/390-throw.jpg) | [Catch](evidence/390-catch.jpg) | [Inspect](evidence/390-inspect.jpg) |

## Rollback

For this iteration, redeploy the previous static build from `b1157c3`. For a full rollback switch to main before merging, or revert the integration PR after merging and redeploy. Keep any private build behind its existing access controls. No data migration, secrets or trading configuration are involved.

## Optional authored idle motion

`tools/prepare-idle.cjs` reads a single uncompressed ActorX PSA idle with 120-byte bone records, 168-byte sequence metadata and 32-byte animation keys. In a private build with Three installed, run `node tools/prepare-idle.cjs idle.psa idle.json`. The compiler reconstructs global orientation, aligns shoulder and up axes, removes the initial pose, limits the angular range and emits six quantized quaternion tracks. It ignores root translation, leg motion, scales, props and cameras. Reject sequences with incompatible joint names. The compiler is specific to the tested export convention.

The private host can supply a `window.deskIdles` map keyed by wardrobe key, with prepared JSON values. Bind only reviewed clips from the matching character. `living/idle.js` adds those tracks after the ordinary pose reset and fades them down during locomotion. A station reach, relay or reduced motion disables the layer immediately. Imported motion is independent of operator identity. No walk animation is inferred from a selection-screen pose. Foot planting, running, contact and reaction timing remain procedural.

`tests/idle.test.cjs` exercises the parser using generated data. The private Playwright wardrobe check samples supplied clips across the loop, validates bounded movement and checks suppression on contact and reduced motion. Keep the source sequences and prepared tracks off public hosts.

## Walk styles and character framing

Open **Wardrobe**, choose an operator, then select **Runway**, **Relaxed** or **Brisk**. **Follow** closes the picker and tracks that operator. With reduced motion enabled this selects the standard view. The choice belongs to the operator for this session and survives appearance changes. The built-in fallback retains its standard gait. The private build uses prepared character meshes.

The solver samples hip displacement, pelvis and shoulder angles, arm swing and elbow flexion at the current support phase. The foot planner remains responsible for landing and braking. Emergency movement blends toward the faster take. The tilted pelvis moves the two upper-leg pivots, and the legs solve back to their planted ankles. Reaching and handoff contact have priority. At rest, the operator changes support leg, relaxes one hand toward the waist and can glance toward the follow camera.

Motion data comes from the [CMU Graphics Lab](https://mocap.cs.cmu.edu/), supported by NSF EIA-0196217. Subject 91 trials 30, 23 and 22 supply the runway, relaxed and brisk cycles. Bruce Hahne prepared the [2010 BVH conversion](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/091). Only derived stride curves ship here. To rebuild, place the corresponding BVH files in a local directory as `30.bvh`, `23.bvh` and `22.bvh`. With Three 0.170.0 installed, run `node tools/prepare-stride.mjs directory > living/strides.js`. No capture files or model downloads are needed at runtime.

## Private gameplay motion

The earlier single-character viewer was useful for motion review. The implementation here runs in the root Babylon dashboard. Public builds retain the three CMU styles. A private host may supply validated cycles before startup to expose **Wardrobe → Game walk**. It then starts each operator in that style. The operator, costume and walk selectors stay independent.

### Findings for Gemini, GPT and Noel

* The two 1048502 FBX variants returned zero clips in Three 0.170.0. The gameplay PSKX has 350 joints, 67,401 points, 105,470 faces and 28 morph records. The lobby PSKX has 717 joints and 34 morph records. The latter exceeds the compiler limit. Neither count is a measure of animation quality. The optional HoverIdle export shares 290 and 710 names respectively. We only sample selected upper-body deltas from that idle.
* Look outside the costume folders. Season 7.5 / Animations contains Walk_Fwd_C (33 frames), Run_Fwd_C (25), Stop_Fwd_C (32) and Turn_R90_C (33), plus directional variants. I inspected the binary headers and track names. Each has 493 tracks, with 239 name matches to the 350-joint 1048502 mesh. Nearby 1061 actions suggest a Black Cat association. The generic filenames and shared names establish neither authorship nor complete skeleton equivalence. No Psylocke-specific gait or animation blueprint was established.
* The private build uses the forward pair only. Stop and turn remain procedural. No whole-body clip is played over the contact solver. The game cycles drive pelvic displacement, pelvis and shoulder orientation, arm swing, elbow variation, wrist pitch and lateral arm movement. Feet stay world-planted under navigation and IK. The solver controls transitions into reach, handoff and inspection. Clip root motion, exact native proportions, imported finger curves and full facial animation remain open.
* The previous compiler blended positions into the rest mesh and then blended them again at runtime. This doubled the mixing for multi-weight vertices. Each joint now maps the original bind point to its own driver-relative origin before GPU blending. Drivers retain the desk dimensions. A 65 mm control-to-wrist offset on the prepared mesh makes a fixed driver socket an unreliable contact witness. The extended path calibrates to the wrist and middle knuckle and remeasures them after IK. The 86 mm offset approximates palm thickness and the outlined signal radius. Contact error is a landmark residual, not a measurement of surface penetration.
* Gemini can validate opacity and iris channels independently on #11. The two hair instances reference the same masked texture with a cutoff of 0.3333. The private test used red as alpha and the instance tints. This is an approximation of the stylized shader. GPT can reuse the decoder for a future worker importer after resource limits and browser packaging review. Noel can expand tests for deflected trajectories and measure visual fingertip clearance. No collaborator branch was changed.

### Build and validation

Keep inputs, generated files, footage and local maps outside Git. Use the Node dependencies above. For the narrow offline ActorX route run these commands in a private build workspace.

```sh
node tools/prepare-rig.cjs source.pskx diffuse-directory actor.glb
node tools/prepare-locomotion.cjs Walk_Fwd_C.psa Run_Fwd_C.psa cycles.json
```

The decoder expects ActorX points, 16-byte wedges, 16- or 32-bit triangle indices, per-point normals, materials, a parent-first skeleton of at most 600 bones and raw weights. It retains the strongest four influences and normalizes their sum. Unsupported layouts fail closed. Optional maps.json entries can specify file, RGB tint, mask, channel (default 0), cutoff or skip. Skip weapons in the operator build. The prepared gameplay look measured 365 joints including 15 control nodes, 18,113 triangles and six embedded textures.

Set window.deskLocomotion to the parsed JSON on the private host alongside the wardrobe. The compiler reconstructs world-space landmarks in centimetres, converts to metres and aligns each half-cycle to alternating leading ankle extrema. It removes static offsets and samples 32 phases. The dashboard blends walk and run by speed, samples by step phase and suppresses gait on reduced motion or contact. No downloads, API keys or remote inference are required by the motion code.

The synthetic tests cover both face formats, influence order, malformed weights, invalid parents, contact phase alignment and motion suppression. Private Playwright exercises both concurrent lanes and displaces only the receiving middle knuckle during flight to test a real miss with the control unchanged. A separate fix updates Cancel on the first rendered frame of a burst instead of waiting for the 160 ms telemetry refresh. Existing event IDs, leases, recovery and financial boundaries remain unchanged.

For rollback remove deskLocomotion for the previous CMU choices. To revert all changes, revert the integration commit on the PR branch and restore the previous private deployment together with its corresponding compiled wardrobe. Keep raw models and derived motion outside the public workflow.

## Attention, recovery and close-up review

This implements selected local controls from [Gemini's research at 603f3d3](https://github.com/cas1111199999/oracle-x-living-desk/blob/603f3d31f560b6710b4937d0a9315702796de7f1/docs/LIVING-3D-CHARACTER-DEEP-RESEARCH.md). The timing values below are animation tuning choices. No external model or microphone is involved.

1. Use **Wardrobe → choose operator → Follow → Close-up** to inspect the head in the actual dashboard. **Full body** pulls back. **Exit cinema** and **Less motion** restore the normal camera limits. The view stays attached to the selected operator during tasks. Turning toward a dock uses a three-quarter angle to reduce occlusion by the raised signal.
2. The linked eye pivots determine the neutral sightline. In a four-look sample the pivot centre varied by about 21 mm vertically. A constant 45 mm head offset aimed some looks too high. The head and the eyes now use the same passing colleague or task focus, with a faster eye response. Large shifts leave a short corrective movement. Small drift stays limited during fixation. Blink requests wait through anticipation, flight and absorption. Inspection and return drive different brow positions on supported rigs. Legacy grouped lids have less control.
3. A released reach starts a 280 ms blend from the last displayed head, arm and wrist rotations. It extrapolates at most 0.14 rad from the previous pair of displayed poses. A new constraint cancels the blend immediately. The foot solver, measured palm gates, event identity and lease logic are unchanged. Babylon 9.40.0 already handles opposite quaternion signs in SlerpToRef. A browser test exercises that implementation directly with equivalent opposite-sign samples and interrupted recovery.
4. Hair and hem deflection use an analytical damped spring. The step is exact for a constant target. Acceleration and turn inputs still depend on the sampled motion. The engine requests default power preference. No private engine arrays are cleared. The wardrobe test checks that the scene returns to its starting counts for skeletons, meshes, materials, textures, transform nodes and animation groups. This cannot establish total memory reclamation or GPU precision on iOS.

### Material handoff for 1048502

The gameplay mesh has 28 bilateral body correctives for shoulders, elbows, wrists, legs and knees. They cannot provide facial expressions. The weighted eye ball, upper blink, lower lid and brow joints can. A close-up also exposed an incorrect material assignment that hid pupil motion.

* Eyes_01 has 259 retained vertices on the eye balls in the test build. The source instance specifies IrisUVRadius 0.13. The private maps.json selects the matching diffuse and sets `"irisRadius": 0.13`. The compiler bakes that centered iris into a simple sclera with a dark edge and a small static reflection. Use this option only on confirmed iris-only maps.
* Eyes_03 in the earlier build had 106 retained vertices, including eyelid weights in front of the eyeballs. Its instance lists no textures and uses translucent unlit shading. The previous opaque iris assignment covered the pupils. The private override now uses `"skip": true` for this overlay. Gemini can replace that approximation with a calibrated translucent layer. Keep it separate from the rotating eye material.
* The optional per-material keepRatio trades geometry for detail. The private test uses 0.69 for Head and 0.27 for Hair_01, totaling 23,642 triangles on this look. Other profiles retain their previous defaults. Flyaway hair, highlights and eyelid closure still need per-costume review.

The test suite checks gaze limits, blink suppression, reduced motion, restoration and the spring response at 20, 30, 60 and 120 Hz. The checks use synthetic input in CI. Never attach private comparison images or source materials to the public PR. To roll back this pass, revert the change on the integration branch and restore the previous private version with its matching look.

## Wrist alignment on extended rigs

The extended compiler puts each hand control 328 mm from its elbow. The weighted wrist sits 65 mm back toward that elbow. Rotating the control at the palm used to swing the wrist away from the end of the forearm even when a signal landed on target. This is separate from the twist distribution discussed in [Gemini's animation review](https://github.com/cas1111199999/oracle-x-living-desk/pull/11).

At load time the expression adapter checks the source wrist and knuckle, then moves each matching hand pivot to the wrist. Opposite local offsets cancel at rest. The IK solver now uses a 263 mm lower arm on that layout and the socket is expressed relative to the new pivot. Legacy controls retain their existing dimensions. No asset re-export is required. The palm continues to use live landmarks and the same contact tolerances.

Run `node tests/desk-browser.cjs` with the browser dependencies above. The synthetic test uses a rotated root, six targets and partial reaches. It checks both wrists, bind preservation, palm reach and a deliberately displaced knuckle. The late-cancel check tracks the requested event across concurrent settlements. The test records receipts in the browser probe only.

In a private 365-joint test rig, the largest distance between the weighted wrist and the expected forearm endpoint was 44.2 mm before the change and below 0.01 mm afterward over 180 fixed samples. This measures joint alignment. It does not establish finger clearance, wrist angle comfort or real-time performance. The other looks still need visual checks. Revert the wrist alignment commit to restore the previous pivots.

## Team briefing and research coverage

Run **Team relay**, wait for a dock and open **Briefing** next to Wardrobe. **Review** follows that receiver. **Review relay** follows all retained findings for that event in hop order. **Read aloud** requests a local English system voice on tap. If none is available the caption remains. Exit cinema to interrupt. Clear history removes the briefing entries and cues. The independent operational log and coordinator still retain their normal simulation records.

This implementation builds on PR #11 without merging its branch. Sources pinned for review are the [staging guide](https://github.com/cas1111199999/oracle-x-living-desk/blob/badc4cf/docs/ANIMATION-FIDELITY-AND-STAGING-GUIDE.md), [group and companion spec](https://github.com/cas1111199999/oracle-x-living-desk/blob/2318921/docs/ASTRA-LIVING-COMPANION-AND-GROUP-SPEC.md) and [deep research](https://github.com/cas1111199999/oracle-x-living-desk/blob/603f3d31f560b6710b4937d0a9315702796de7f1/docs/LIVING-3D-CHARACTER-DEEP-RESEARCH.md).

| Research area | Dashboard implementation | Remaining work |
| --- | --- | --- |
| Facial physiology | Existing linked eye, blink, neck and gaze controls plus two Gaussian radial basis functions in affect space for brow height and lower lids. Coefficients are hand tuned in meters. | Validate per-costume skin weights, wrinkle maps, corneal contact and perfusion with Gemini. |
| Movement and choreography | Existing stride, twist, wrist calibration, springs and recovery. All four response slots sample one fractional 60 Hz clock. Speakers lead, senders acknowledge 12 frames later and peers stagger by slot. Contact tasks suppress gesture overrides. | Authored synchronized clips, paired body contacts, DQS and trained corrective shapes need separate rig validation. |
| Intent and generation | Existing simulation routes select tasks locally. A review selects an existing causal path by ID. | Motion generators, video pose inference and sandboxed Blender execution have no runtime backend here. No latency claim. |
| Speech | An explicit tap selects a localService voice. Start and boundary events gate a procedural jaw envelope on supported extended rigs. A ten-second simulation watchdog, hiding the page, reduced motion and exit cancel it. | No phoneme alignment, microphone, cloned voice, remote service or audio quality guarantee. |
| Memory and affect | At most 32 frozen finding records live in memory. Up to four live cues wait behind the speaker. Pleasure, arousal and dominance ease toward role and alert targets with 220 ms half-life and release over 1.1 s half-life. These are animation parameters. | No user profiling, durable memory or vector store. |
| Props and state verification | Only coordinator-confirmed station arrivals generate records. Recovered tiles produce none. Review never emits an event, acquires a lease or duplicates a tile. | Generated PBR objects and general affordance inference remain research. Noel can extend contact tests to new object shapes. |

The dashboard tests exercise both viewport sizes and camera review. Private runs also drive linked jaw nodes using mock browser speech callbacks. Device speech synthesis and real iPhone timing need device verification. To roll back the briefing layer, revert its single integration commit or restore private version 4. Version 4 predates the wrist fix from PR #12.
## Foot contact and side view

This pass adapts the push-off, swing, heel landing and camera ideas in [Gemini's staging guide](https://github.com/cas1111199999/oracle-x-living-desk/blob/603f3d31f560b6710b4937d0a9315702796de7f1/docs/ANIMATION-FIDELITY-AND-STAGING-GUIDE.md). It uses the existing stride curves. No new animation clip is required.

* Choose **Wardrobe → operator → Follow → Side view**. The camera follows the operator's heading at a field of view of 0.62 radians. Drag or zoom to take over the orbit for nine seconds. **Front view** restores normal tracking. **Close-up** and **Exit cinema** also clear the override.
* Imported operators plan by distance, with a short first step, a half-metre target at cruising speed and a time limit for slow turns. Unused frame time carries into the next moving step. The hips lower as the second foot approaches the floor.
* The compiler mirrors the source side names. Both foot chains must have plausible ankle-to-ball offsets before foot roll is enabled. The planner shifts the ankle before leg IK and bends the toe back during push-off. The heel and toe tip offsets approximate the test shoe. Unknown chains keep the original lift curve. A shared radial texture softens the contact shadows.
* Run `node --test tests/gait.test.cjs` for clearance, braking, turns and the six-second straight walk at 1.145 m/s. That walk lands 14 times at 20, 30, 60 and 120 Hz. The browser suite checks the side view, manual override and mobile control layout.

A separate private comparison sampled one extended rig at 30 Hz for six seconds. Across 438 weighted vertices per sole, the lowest sample stayed 0.6 mm above the floor. Peak clearance fell from 102.6 to 52.1 mm and the largest downward hip change between frames fell from 25.15 to 8.33 mm. Other footwear, turning contacts and physical phone performance need separate checks. Keep the rig and renders private. Revert this commit to restore the previous planner and camera together.

## Local wardrobe and director (PR #13 integration)

Use Node 22 or newer. Install the pinned renderer, offline conversion dependencies and optional WebSocket transport in the repository.

```sh
npm install --no-save --ignore-scripts babylonjs@9.40.0 babylonjs-loaders@9.40.0 three@0.170.0 sharp meshoptimizer ws@8
mkdir -p .runtime
cp node_modules/babylonjs/babylon.js node_modules/babylonjs-loaders/babylonjs.loaders.min.js .runtime/
node tools/prepare-collection.cjs /path/to/extracted-collection
node tools/serve-local.cjs
```

Open http://127.0.0.1:8080/ and choose a character under Wardrobe. For deterministic matches put files under mod-N/ where N is a numeric catalog ID. A name match is a suggestion. Inspect the private ingest report before use. Input may also live in private-assets/inbox. The CLI handles compatible GLBs, static ActorX models with adjacent textures, and playable WAV, OGG and MP3. It reports archives, Wwise banks, FBX, MVP timelines and unsupported layouts for offline extraction or conversion. Never publish the source folder, generated manifest, recordings or compiled files. The 168 entries are metadata. A test exercises every ID with synthetic filenames.

The loopback server loads desk-private.js when present. Optionally set window.deskCatalogUrl before the dashboard scripts to a trusted private HTTPS private-catalog.json on a phone. The host must grant CORS for the page and serve its own media URLs. Use short-lived signed URLs, including each asset. Never embed permanent keys. Localhost always refers to the device running the browser.

Goon Mode uses the selected operator and supports all nine presets. Try “group orbit for 8 seconds”. Local speech recognition requires an installed language pack and browser support. Exit / Restore, Escape and hiding the tab clear temporary layers. A stage requires a matching local outfit or separate clothing meshes. Camera movement yields for nine seconds on manual input. No control sends orders or changes simulation custody.

To include the optional transitions use the following offline command and choose Load motion in Wardrobe. The first two files provide the synchronized torso and arm tracks plus a measured ankle excursion for each side. The last three add bounded pose changes after subtracting initial and final positions, so navigation retains the actual heading. The two-input format remains supported.

```sh
node tools/prepare-locomotion.cjs Walk_Fwd_C.psa Run_Fwd_C.psa private-assets/cycles.json Stop_Fwd_C.psa Turn_L90_C.psa Turn_R90_C.psa
```
