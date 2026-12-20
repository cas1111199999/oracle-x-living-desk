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

The handoff core uses the lease token internally. The presentation keeps the original event ID on the visual and in the job, log and final local receipt. The coordinator records pickup and reconciled station custody. During a hop the handoff core and visual track the current holder or flight. Wrist transforms are solved after gait and read in world space. Pickup, release and dock checks use a 3.5 cm tolerance. Catch uses the core's 12 cm limit. A miss, prolonged frame gap or cancellation keeps the lease through a return animation. Hiding the page and enabling reduced motion reconcile immediately. A frame gap over 250 ms cancels outstanding presentations as a batch. The receipt is a bounded, in-memory UI summary. It has no execution callback.

## Rig and performance constraints

Existing two-bone IK, planted feet and procedural acceleration drive the scene. Faster travel uses the same gait with increased speed, lean and arm swing. Separation and steering use body and pedestal radii on a flat deck. They do not guarantee collision-free limbs, crossing trajectories or paths in every crowd. The flight is a deterministic arc to a prepared receiver. Head aim, visor changes, nods and arm gestures are the available expressions. These rigs have no articulated eyes or fingers.

**Load GLB** keeps the strict LivingDesk.v1 profile check. Other validated files remain preview-only. Swap a live operator between leases. For future character work, use #8 to verify axes, bind pose, scale, joint limits and palm offsets, then implement a validated profile adapter in `pose.js`. Apply the calibrated anchor to both the wrist solve and measurement, and repeat displaced-hand and port tests before enabling a profile. No detailed imported character has been verified here.

The dashboard substeps pose updates at up to 50 ms per step, renders once per frame and polls queued work every 180 ms. Each lane reuses a nine-point trail, two plot textures and one signal. Quality steps down when the recent p95 exceeds 43 ms. Manual quality selection disables adaptation for the session.

## Validation

Run from the repository root.

```sh
node --test tests/*.test.cjs */tests/*.test.cjs rig-lab/motion-inspector/tests/*.test.cjs
node tests/desk-browser.cjs
```

The second command uses optional Playwright and Chromium with WebGL. Set `CHROMIUM_PATH` for an installed binary, `BABYLON_DIR` for cached CDN scripts and `DESK_EVIDENCE` for a capture directory. The probe wraps the dashboard factory only in the browser test. It checks measured contact, station sequence, exclusive use, displaced-hand failure, cancellation before and after contact, timeout, background recovery, touch controls, chart hold, burst limits and reduced motion.

### Captured run

Headless Chromium with software WebGL, cached Babylon scripts and a 1× device scale. Each row covers the active portion of a Team relay with screenshots enabled. FPS uses total frames divided by summed engine frame intervals. Heap is peak observed JS heap, excluding GPU memory. Latency covers enqueue through the final three-hop dock. The on-screen HUD instead shows rolling values.

| Viewport | Frames | Mean FPS | Frame p95 | Peak JS heap | Task time | Final quality |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 390 × 844 touch emulation | 697 | 38.6 | 31.8 ms | 90.4 MiB | 18.03 s | Mobile |
| 1200 × 760 | 456 | 25.2 | 56.6 ms | 85.0 MiB | 18.06 s | Low |

Both jobs completed in each run. The minimum sampled root separation exceeded 1.60 m and the maximum measured catch error was below 1 mm in these prepared stances. These are single-run observations. Physical iPhone Safari, workstation GPU performance, thermal behavior, long-session memory growth and detailed imported characters remain unverified. The desktop result fell short of 30 FPS.

| Layout | Two concurrent tasks | Catch absorption | Chart expansion |
| --- | --- | --- | --- |
| Desktop | [Throw](evidence/1200-throw.jpg) | [Catch](evidence/1200-catch.jpg) | [Inspect](evidence/1200-inspect.jpg) |
| Portrait | [Throw](evidence/390-throw.jpg) | [Catch](evidence/390-catch.jpg) | [Inspect](evidence/390-inspect.jpg) |

## Rollback

Before merge, switch back to main. For a deployed integration, revert the dashboard integration commit and redeploy the prior static files. The runtime snapshots are inert once those script tags are gone. Remove snapshots only if no independently reviewed contribution depends on them. No data migration, secrets or trading configuration are involved.
