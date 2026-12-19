# Living Desk simulation update

Based on cas1111199999/oracle-x-living-desk at 4108ee0bc01ee16012a53fb4d204b56813ae51f8.

## Review and apply

Preview index.html in a browser with WebGL and a network connection for the existing Babylon.js scripts. The file contains the full updated prototype. Do not append the older triggerEvent snippet.

If main still matches the revision above, copy index.html and tests/routing.test.cjs onto a new branch. If the source has changed, review the diff against that revision before integrating. Leave the existing README in place.

## Changes

- Ruby and Emerald keep one outstanding station request through contention. Repeated alerts still update the simulated samples. An agent can redirect a patrol and finish an interaction in progress.
- Agents step away after inspecting a terminal. Steering limits and a timeout prevent an agent from holding a station indefinitely. A timed-out visit releases its reservation and logs the failure.
- Terminal screens face the camera. Phone layouts fit all four screens in the overview and allow log scrolling. Missing WebGL or a failed engine download now displays an honest retry message.
- No change to trading services, credentials or live data.

## Verification

Run `node --test tests/routing.test.cjs` from the extracted folder. All four scheduling tests passed on Node 24. Browser checks used headless Chromium and Babylon.js 9.40.0. The original busy-station case lost Emerald's request. In an accelerated simulation with 284 button events over 315 simulated seconds, both busy terminals reached their specialist, and all reservation checks passed. The 173 inspections include routine patrols and grouped alerts.

Checked the simulation label, event buttons, quality changes, panel bounds and missing-engine display. Viewports were 360 × 740, 390 × 844, 430 × 932, 844 × 390 and 1366 × 768. These were emulated sizes. Physical iPhone Safari, sustained device performance, GLB imports and deployment remain unverified. The existing CDN URLs are unpinned. The retry message does not provide a working 2D dashboard.
