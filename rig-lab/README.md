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
- **`fps.medianFrameTimeMs` & `fps.p95FrameTimeMs`**: Median and 95th-percentile frame delta times in milliseconds computed from a rolling window of up to 120 rendered frames (`engine.getDeltaTime()`, excluding tab-hidden spikes ≥ 500ms).
- **`warnings`**: Automatically flags missing skeletons, zero clips, unmapped `idle`/`walk` clips, or unusual height scales (`< 0.2m` or `> 5.0m`). Local paths and binary data are never included in the exported JSON.

## Tests & Verification

Run the Node.js test suite from the repository root:

```bash
node --test rig-lab/tests/rig-lab.test.cjs
```

The automated suite covers:
1. Original 3-bone rigged GLB validation (`Idle` & `Walk` clips).
2. Plain unrigged mesh GLB validation and missing-rig/clip warnings.
3. Malformed GLB rejection (bad magic, truncated file, malformed JSON).
4. External reference blocking (`https://` image URI and relative `../secret/model.bin` buffer URI) vs. embedded `data:` URI acceptance.
5. Three consecutive model replacements via `RigSessionManager` (verifying full disposal, single scene/render loop, and rollback preserving the previous model on a failed 4th load).
6. v1 JSON report schema and path/binary omission.
7. Camera framing math for `390×844` portrait, `844×390` landscape, and `1366×768` desktop viewports.

### Verification Gaps
- Unit tests were authored for Node 20+/24 (`node:test`) and need to be executed in a Node environment.
- Live headless Chromium (`390×844`, `844×390`, `1366×768`) and physical iPhone Safari touch/WebGL checks remain to be verified after opening the PR.
