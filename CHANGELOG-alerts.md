# Living Desk simulation update

## Cooperative dashboard relays

Choose **Team relay** in the root dashboard to follow a three-hop signal while a separate risk alert is handled. Tap an expanded chart to hold it, or choose **Less motion** for text summaries. See the [integration guide](living/README.md) for the dependency revisions, measured results, screenshots, test commands and rollback procedure.

## Local character assignment and motion review

1. Follow an agent and choose **Load GLB**. In Overview the default target is Emerald. The button shows the current target.
2. A self-contained character exported with the LivingDesk.v1 profile replaces that operator for this page session. The local file stays in your browser. Reload to restore the built-in team. Other self-contained GLB models open as independent previews. Convert FBX files before loading.
3. Use **Rig Lab** and then **Motion Inspector** to review clips, step frames and check foot contact. Choose **Open GLB** in each viewer to load your own file.

The supported profile uses 15 meter-scale joints, with the hand joints at palm contact and feet above the ground by 151 mm in the rest pose. The exact rest translations and hierarchy are checked in operator-rig.js. This is a specific export format. Arbitrary skeletons still require conversion. No character models are bundled with this update.

Run `node --test tests/*.test.cjs rig-lab/tests/*.test.cjs rig-lab/motion-inspector/tests/*.test.cjs` from the root.

## Operator rig and follow camera

- Select an agent in the roster to follow it. Select it again or choose Overview to return. Foreground charts fade during follow mode. Select Rig Lab to inspect the built-in operator and its Idle and Walk clips.
- All four agents use a generated 16-joint GLB with hard panels, a blinking visor and matching signal colors. Live movement drives the skeleton directly. Basic controls remain visible if the GLB loader fails. Loading another file is still a separate inspection feature.
- The standalone walk clip cycles in place. The desk uses the foot planner and the station arm solver instead. Flat ground only.
- Run `node --test tests/*.test.cjs rig-lab/tests/rig-lab.test.cjs`. The operator tests check the bind pose, mesh data, animation loops and foot contact at sampled keys.
- Checked dashboard layouts in Chromium at 360 × 740, 390 × 844, 430 × 932, 844 × 390 and 1366 × 768. Tested the operator in Rig Lab at 390 × 844, 844 × 390 and 1366 × 768. Physical iPhone Safari remains unverified.

## Walking and turns

- Each procedural agent now has two articulated legs. A planted ankle stays at a fixed position in the room while the other foot moves. The swing duration adjusts as the supporting leg extends. The knees flex toward the agent's heading.
- Agents accelerate, brake near the terminal, turn before walking and look toward the turn. Arm swing follows the stance. The existing wrist solver takes over for the transfer.
- Run `node --test tests/*.test.cjs` from the repository root. All 11 tests passed. Fixed-step Chromium simulations at 20, 30 and 60 Hz ran 284 alerts each. Across 6,102 completed steps the measured horizontal drift between successive planted samples was zero. These are simulated step rates, not measured phone performance.
- These changes apply to the built-in rig on flat ground. Imported character retargeting, terrain adaptation and physical iPhone testing remain open.

## Station controls

Tap a chart to see its station up close. Select Overview to return to the room. Sim Risk Alert sends Emerald to Risk Shield. Sim Momentum sends Ruby to Momentum.

- A station's visitor picks up a signal, carries it along an arc and docks it. A successful hand contact at the dock triggers one simulated sample. User alerts still update the display immediately.
- Two rotating joints and a wrist anchor drive the procedural right arm. Interrupted visits restore the signal and release the reservation.
- Run `node --test tests/*.test.cjs` from the repository root. The seven tests cover scheduling, pose calculations and cleanup.
- A local Chromium test with 284 simulated alerts over 315 simulated seconds observed 169 pickups and 169 drops. Tapping all four charts and returning to the overview worked at 390 × 844. Physical iPhone Safari and imported character rigs remain untested.

## Alert routing and mobile view

Based on 4108ee0bc01ee16012a53fb4d204b56813ae51f8. GitHub Pages deployed the routing update at 7430717.

- Ruby and Emerald keep one outstanding station request through contention. Repeated alerts still update the simulated samples. An agent can redirect a patrol and finish an interaction in progress.
- Agents step away after inspecting a terminal. Steering limits and a timeout prevent an agent from holding a station indefinitely. A timed-out visit releases its reservation and logs the failure.
- Terminal screens face the camera. Phone layouts fit all four screens in the overview and allow log scrolling. Missing WebGL or a failed engine download now displays an honest retry message.
- No change to trading services, credentials or live data.

## Verification

Run `node --test tests/routing.test.cjs` from the repository root. All four scheduling tests passed on Node 24. Browser checks used headless Chromium and Babylon.js 9.40.0. The original busy-station case lost Emerald's request. In an accelerated simulation with 284 button events over 315 simulated seconds, both busy terminals reached their specialist, and all reservation checks passed. The 173 inspections include routine patrols and grouped alerts.

Checked the simulation label, event buttons, quality changes, panel bounds and missing-engine display. Viewports were 360 × 740, 390 × 844, 430 × 932, 844 × 390 and 1366 × 768. These were emulated sizes. Physical iPhone Safari, sustained device performance, and GLB imports remain unverified. The existing CDN URLs are unpinned. The retry message does not provide a working 2D dashboard.
