# Rig Lab — Standalone Mobile GLB Viewer

Standalone local GLB rig and animation inspector for the Oracle X Living Desk milestone. Lives entirely under `rig-lab/` with no backend or build step so it runs directly on GitHub Pages and mobile browsers.

## Usage

Open `rig-lab/index.html` on GitHub Pages or via any local static server:

```bash
npx serve .
# then open /rig-lab/index.html
```

- **Pinned engine versions:** `babylonjs@7.30.0` and `babylonjs-loaders@7.30.0` via jsDelivr.
- **Local-only security:** Files stay in the browser (`File.arrayBuffer()`). `validateGlbBuffer()` parses the GLB binary header and JSON chunk before Babylon.js loads it, rejecting malformed files and any external `buffer`, `image`, or extension `uri` references (only embedded binary chunks or `data:` URIs are accepted).
- **Built-in Test Rig:** Tap **Test Rig** to load an original, programmatically generated 1.70m 3-bone GLB (`Hips`, `Spine`, `Head`) with `Idle` (1.6s) and `Walk` (1.0s) clips.
- **Controls:** Touch orbit & pinch zoom, `Front` / `Side` / `Back` / `Reset` camera presets, clip selector, play/pause, loop, scrub slider, playback speed (`0.25×`–`2×`), manual `Idle` / `Walk` clip mapping, and JSON report export.

## How Measurements Are Taken

- **`heightMeters`**: Computed from the merged world-space bounding box (`max.y - min.y`) across all visible geometry meshes (`getTotalVertices() > 0`) after calling `computeWorldMatrix(true)` and `refreshBoundingInfo(true)`. The model's lowest point (`min.y`) is grounded to `y = 0` on the reference disc.
- **`boneNames`**: Unique bone names collected across all `skeletons` in the loaded `AssetContainer`.
- **`clips`**: Each `AnimationGroup`'s name and `durationSeconds = (group.to - group.from) / fps`, where `fps` is read from the first targeted animation (defaulting to `60` for glTF).
- **`clipMap`**: Exact clip names for `idle` and `walk` (manually selectable in the **Idle / Walk** tab), or `null` when missing/unmapped.
- **`fps.medianFrameTimeMs` & `fps.p95FrameTimeMs`**: Median and nearest-rank 95th-percentile frame delta times in milliseconds computed from a rolling window of up to 120 rendered frames (`engine.getDeltaTime()`, excluding tab-hidden spikes ≥ 500ms).
- **`warnings`**: Automatically flags missing skeletons, zero clips, unmapped `idle`/`walk` clips, or unusual height scales (`< 0.2m` or `> 5.0m`). Local paths and binary data are never included in the exported JSON.

## Tests & Verification

Run the Node.js test suite from the repository root:

```bash
node --test rig-lab/tests/rig-lab.test.cjs
```

The Node suite covers the generated test rig, static meshes, malformed files, blocked references, embedded data, replacement and rollback, overlapping loads, frame statistics, the report format and camera fitting.

### Browser verification

Run the viewer with the pinned Babylon.js 7.30.0 scripts. Check the following on a 390 × 844 touch viewport, an 844 × 390 touch viewport and a 1366 × 768 desktop viewport.

1. Confirm the full model is visible above the controls or beside the inspector. Try Front, Side, Back, Reset and the drawer toggle. Rotate the viewport and check the height remains 1.70 m.
2. Pause Idle, scrub to halfway (0.80 s), switch to Walk, change speed and turn looping off. Confirm the button returns to Play at the end. Replay the clip.
3. Clear and restore the idle mapping. Open Rig Stats, then JSON. Download a report and inspect clip names, durations, frame times and warnings.
4. Replace the model with a plain mesh and then the test rig twice. Check `window.__rigLabDebug()` for a single scene and render loop. Load malformed, empty and externally linked files. Confirm the last working rig still plays.

These checks passed in headless Chromium with emulated phone viewports and desktop dimensions. The test rig uses three articulated blocks for playback checks. It does not model a full human gait. Physical iPhone Safari and performance on user-supplied rigs remain unverified.
