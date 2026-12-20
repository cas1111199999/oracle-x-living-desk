# Cooperative Handoff Lab

Ruby passes one simulated signal to Diamond. Both labs run independently of the dashboard, Gemini's behaviors, and any trading or order system.

## Try the 3D lab

Serve the repository root, for example with `python -m http.server 8000`, and open [the 3D lab](http://localhost:8000/handoffs/rig.html). The [2D lab](./index.html) also links to it. The 3D page loads Babylon.js and its glTF loader from the same CDN as the desk. It generates both GLBs locally with the repository's `operator-rig.js`. No model downloads, uploads or API keys are needed.

- Choose **Pass signal**. Watch the owner change from Ruby to in-transit to Diamond to station.
- Use **Slow motion** and **Pause** to inspect contact. Drag to orbit, then choose **Reset view**.
- Check **Miss catch** before a pass to lower Diamond's hand. The measured distance should exceed 12 cm and Ruby should regain ownership.
- Choose **Cancel** to recover. Hiding the page or a raw frame gap over 250 ms also returns the signal. Pausing deliberately suspends the timer.

## How contact works

The 3D lab uses the desk's built-in skeletons. A two-bone arm solve positions the wrist and orients the open hand. A point 9 cm above the wrist represents the center of the floating signal. Ruby's left hand and Diamond's right hand carry the signal at this point. The receiver reaches the catch pose early and holds it through the contact window. At the end of flight the core checks the last solved hand transform in world space. The miss control changes the arm pose, never the verdict.

Spine movement, head aim, visor changes and an inspection nod provide the reactions. The built-in rigs have no independent eye or finger joints. The trajectory is a deterministic arc. The lab uses fixed stances and targets. There is no collision solver, dynamic approach, arbitrary GLB retargeting, or dashboard scheduler integration. Recovery immediately returns the signal to Ruby and eases the poses back to rest. Reduced motion defaults to slow playback and skips the return blend.

## Core contract

Load `handoff-core.js` as CommonJS or `window.OracleHandoffs`. Create one controller per isolated lane. Call `start({id, mode:'simulation', from, to, release, catch, inspect, dock})` with positions in meters as [x,y,z]. Release and catch must be 0.25–6 m apart. Call `update(dtSeconds,{receiverPalm})` with the measured palm anchor after IK. Only the dependency-free 2D proxy uses a synthetic anchor. The controller allows one transfer at a time and remembers 512 completed IDs.

For future desk integration, reserve both agents and the original signal in the parent scheduler before starting. Keep global deduplication there. Release reservations on either docked or recovered and reconcile the original event ID. The standalone lab does not dispatch desk events.

## Verification

Run from the repository root.

- `node --test handoffs/tests/handoff.test.cjs` runs the dependency-free core tests.
- `node handoffs/tests/rig-browser.cjs` requires Playwright with Chromium and WebGL. It opens the local page at 390 and 1100 px, checks both loaded skeletons at 20/30/60 Hz, and exercises the interactive controls. Optional environment variables are `CHROMIUM_PATH` for an installed binary and `BABYLON_DIR` for cached copies of `babylon.js` and `babylonjs.loaders.min.js`.
- On a physical iPhone, check Safari startup, touch orbit, portrait and landscape layout, background recovery, frame pacing and thermal behavior. Desktop emulation cannot establish those results.

## Changes

- Added the 3D lab, browser checks and a link from the original 2D study. Dashboard files are unchanged. Revert this commit to return to the 2D-only prototype.
- V1 introduced the isolated simulation controller, core tests and 2D lab.
