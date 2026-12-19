# Rig Lab — Standalone Motion Inspector

Phone-friendly Babylon.js motion review page isolated under `rig-lab/motion-inspector/`. Loads immediately with the built-in sample rig from `../rig-lab-core.js`, supports local-only `.glb` files (using the same pre-load GLB validator and disposal manager), and matches Rig Lab's pinned engine and loader versions (`babylonjs@7.30.0` and `babylonjs-loaders@7.30.0`).

## Running the Page

Serve the repository root with any static HTTP server (no build step or backend required):

```bash
npx serve .
# Open: http://localhost:3000/rig-lab/motion-inspector/
```

- **Default startup:** Loads `RigLabCore.createOriginalTestRigGlb()` immediately (`Idle` and `Walk` clips, 3 bones). Because the 3-bone sample does not include `LeftFoot`/`RightFoot` nodes, the foot contact overlay starts in its explicit **Unavailable** state.
- **Operator rig preview:** Append `?operator` or tap **Operator** (when `../../operator-rig.js` is present) to inspect the 16-joint operator skeleton with active `LeftFoot` / `RightFoot` contact markers.
- **Local GLB files:** Tap **Open GLB** to inspect a local self-contained `.glb`. Files stay in the browser; malformed files and external buffer/image/extension URIs are rejected via `RigLabCore.validateGlbBuffer` before Babylon.js resolves them, leaving the previously loaded model active.

## Controls & Overlays

- **Clip & Speed:** Select any clip in the GLB and adjust playback speed (`0.25×` to `2.0×`). If a GLB has zero clips, an unavailable notice is shown and transport controls disable cleanly.
- **Transport & 30 fps Stepping:** Play/Pause, Loop/Once toggle, Scrub slider, and **-1f / +1f** buttons that pause playback and step by exactly one frame at `30 fps`, clamped to `[0, totalFrames]` (`[0, duration]`).
- **Camera Views:** Touch orbit & pinch zoom plus **Front**, **Side**, and **3/4** preset buttons.
- **Ground Grid & Foot Contact Overlay:** Displays a 0.5m / 1.0m ground grid on `y = 0`, live active frame (`30 fps`), time, and clip duration. When `LeftFoot` and/or `RightFoot` nodes exist in the GLB, calibrates grounded rest clearance, displays live **Planted / Lifted** clearance readouts, and projects 3D ground contact rings directly beneath each foot. Missing foot nodes display an explicit **Unavailable** status.

## Running Tests

Run the dependency-free Node test suite from the repository root:

```bash
node --test rig-lab/motion-inspector/tests/motion-inspector.test.cjs
```

Tests cover:
1. 30 fps frame ↔ time conversions and AnimationGroup frame coordinate mapping.
2. Start/end clamping for single-frame stepping and timeline scrubbing (including fractional durations).
3. Unavailable timeline states for missing clips, zero duration, and non-finite inputs.
4. Foot contact evaluation across missing, partial, calibrated planted, and lifted `LeftFoot`/`RightFoot` nodes.
5. Camera preset definitions (`front`, `side`, `three-quarter`).
6. File-switching disposal of previous models and `AnimationGroup`s via `RigLabCore.RigSessionManager`.

## Viewport & Browser Verification Notes

- **Responsive CSS Grid Layout:**
  - `390×844` (portrait phone): stacked grid (`hud` → `notice` → `view` → `camera` → `panel`) with `40px` coarse touch targets and unobstructed canvas sizing.
  - `844×390` (landscape phone) and `1366×768` (desktop): two-column split with the 3D viewport + camera bar on the left and motion controls on the right, plus a `Hide`/`Show` collapse toggle.
- **Read-only inspection hook:** `window.__motionInspectorDebug()` exposes `sceneCount`, `renderLoopCount`, `loadCount`, `disposeCount`, `activeAnimationGroupCount`, `cameraView`, `activeClip`, `timeline`, and `footContact`.
- **Verification gaps:** Authored via GitHub MCP without a local Node or browser runtime; running `node --test`, headless Chromium viewport checks (`390×844`, `844×390`, `1366×768`), file-switch disposal checks, and physical iPhone Safari checks remain to be executed during PR review.
