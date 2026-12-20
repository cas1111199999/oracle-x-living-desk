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

The adapter checks the upright bind pose and tries conjugated rotations for reversed exports. It normalizes scale and limb directions, rebases skin weights onto the source joints under the desk control chain and reduces geometry and diffuse maps. It rebuilds the rest pose. Source clips, morph targets, texture alpha, complex shaders and equipment dynamics do not carry through this step. Detailed profiles use joint-driven finger curl, gaze and blinks where supported. The prior lightweight profiles have grouped finger motion. Task motion is procedural with quaternion blending. Automatic clip retargeting and PSKX support remain open.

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
