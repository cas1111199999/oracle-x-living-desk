# oracle-x-living-desk
# ORACLE X — LIVING DESK

## Master engineering specification and AI developer handoff

**Status:** V0.1 experimental browser prototype; production implementation not yet validated.  
**Primary developer interface:** iPhone, GitHub, Gemini, ChatGPT.  
**Target workstation:** Windows, RTX 2070 (8 GB VRAM), 16 GB RAM.  
**Existing Oracle interface:** https://oracle-x-desk-qsnt.resplendentlavender32.chatgpt.site  
**Asset archive:** https://drive.google.com/drive/folders/1Z_lfZASvIwFbdsqVw6AiV7Sh8hO46wGu

## 1. Mission

Build a living, cinematic, real-time trading command center where autonomous 3D characters physically operate the interface. The characters must not be decorative avatars or videos playing beside a dashboard. They should appear to inhabit a coherent space, notice information, walk toward it, manipulate it, communicate findings, and react to other characters and market events. The experience should remain useful as a trading interface, not become an animation that obscures the data.

The long-term visual target is game-quality stylized characters, expressive faces, convincing body mechanics, coherent lighting and responsive interaction. Marvel Rivals character assets are candidate private development references, subject to permissions and licensing. Build an asset-agnostic system so original or properly licensed characters can replace them without changing the runtime. Do not publish extracted game assets to a public repository or public website without appropriate rights.

## 2. Instructions to Gemini and collaborating developers

Act as a senior graphics, animation, web and systems engineer. Inspect actual repository files before proposing edits. Do not assume the published Oracle site exposes its source. Treat the new GitHub project as a separate sandbox. Preserve working functionality, make small testable commits, and maintain a changelog. Prefer working implementations to mockups or ambitious claims. Never claim a model, animation, integration or performance target is verified without a test. Do not require the owner to type long commands on a phone; provide complete files, patches or short copyable steps. If a capability is unavailable, report it and propose the smallest viable alternative. Never request or expose private keys, seed phrases or exchange credentials. Do not make live trades during development.

At the start of each development session report: repository revision, files inspected, working features, next deliverable, blockers. At the end report: files changed, tests run, results, known defects, next step. Use GitHub issues for unfinished work. Do not silently overwrite a collaborator's changes.

## 3. Current state and constraints

The V0.1 `index.html` supplied in ChatGPT uses Babylon.js via CDN, procedural sphere-based articulated humanoids, four specialist agents, a simple state machine, simulated charts and events, camera controls and activity log. It is not a verified deployed application. It has no actual imported character rigs, foot locking, facial morphs, physical object grabbing, real market feed, AI inference or secure backend. The first task is to inspect the committed file and validate it on the owner's iPhone. Do not treat these proposed features as implemented.

GitHub Pages hosts static HTML/JS/assets only. It cannot run Python, store secrets securely, convert FBX/PSA models, or run an always-on trading process. Use it for the public-safe visual prototype. Keep real trading services private and separate. The owner is currently working from an iPhone and has Gemini usage available; do not assume access to desktop software or paid cloud resources right now.

## 4. Character roster and behavior

| Agent | Role | Visual direction | Behavior |
|---|---|---|---|
| Diamond | Market intelligence | Cyan/white, elegant | Composed, deliberate, coordinates investigations |
| Ruby | Momentum scout | Red, energetic | Fast attention shifts, decisive gestures |
| Emerald | Risk intelligence | Green, analytical | Careful inspection, protective alerts |
| Amethyst | Predictive intelligence | Violet, mysterious | Reflective posture, compares scenarios |

Candidate skins include Emma Frost, Psylocke, Invisible Woman, Luna Snow, Scarlet Witch, Hela, Magik, Black Widow and Phoenix. Final assignments and costumes remain owner choices. All characters should share the same runtime architecture, not necessarily identical skeletons. Optional character themes can include a sorcerer manipulating holograms and anime-styled operators. Keep presentation non-explicit and compatible with the intended deployment platform.

## 5. Toolchain and what each tool does

| Tool | Purpose | Where |
|---|---|---|
| GitHub / GitHub Pages | Version control, issues, static deployment | iPhone browser |
| Gemini / Google AI Studio | Code generation, review, architecture, debugging | iPhone |
| ChatGPT | Independent review, implementation guidance, asset planning | iPhone |
| Google Drive | Private source asset storage | iPhone / PC |
| Babylon.js | WebGL 3D renderer, skeletons, animation groups, picking | Browser |
| TypeScript + Vite | Modular, typed, reproducible web build | Cloud or PC |
| Blender 4.x | Inspect rigs, materials, retarget and bake animations, GLB export | PC or suitable cloud VM |
| Compatible Blender PSK/PSA importer | Import Unreal ActorX skeletal meshes and clips | Blender |
| glTF Transform / glTF Validator | Optimize and validate GLB assets | Node.js / CI |
| KTX2 / Basis Universal | GPU-friendly compressed textures | Build pipeline |
| Mixamo / licensed motion libraries | Fill missing locomotion and gesture clips | Browser / Blender |
| Playwright | Automated browser interaction and screenshot tests | CI / PC |
| Vitest | Deterministic behavior, event and state-machine tests | CI / PC |
| GitHub Actions | Build, test and deploy static frontend | Cloud |
| FastAPI + WebSockets | Optional private event gateway | PC / private server |
| Tailscale | Optional authenticated remote access to PC | iPhone / PC |

Use free tooling first. Verify current importer compatibility, service quotas and asset licenses before committing to a dependency. No paid service is required for the initial static prototype. Gemini's ability to access a repository, execute Blender or deploy code depends on its actual tools; do not assume those capabilities.

## 6. Known asset archive inventory

These folders were located through Google Drive listings. Their contents have not been downloaded and validated as a complete working asset pipeline.

| Character | Base model folder | Costume/animation source |
|---|---|---|
| Psylocke 1048001 | https://drive.google.com/drive/folders/1gS3XSGIDXgE6wc7skmjQms8RFJ117QTW | Summer 1048502: https://drive.google.com/drive/folders/1g6gXbQzdM5_eUMOBNyP7dl4GyX6tCPNB |
| Luna Snow 1031001 | https://drive.google.com/drive/folders/1uxFk8-nMDoxt9EoqRmmF89JEeelCZNyW | Summer: https://drive.google.com/drive/folders/1AskWOeFogFHlPQzbt9m_3cd_L_4vUQzd |
| Invisible Woman 1050001 | https://drive.google.com/drive/folders/1PkqMBsutFgrIB2PQ9j1hIes-q_K1B8gk | Summer: https://drive.google.com/drive/folders/1tgraVDwig9VQNbWQB0gs24Z2SgcwVS-P |
| Emma Frost 1053001 | https://drive.google.com/drive/folders/1zXaFf7YDkUHlBJnHVNE642A41r98CPmX | Hellfire: https://drive.google.com/drive/folders/1zN1i0tBKO2tHw_p34ruTgmGvYZYW9teD |
| Scarlet Witch | https://drive.google.com/drive/folders/1LgedYv1vMJU7zDZcwpUP3Jzhlss9kRPz | Chaos Phoenix: https://drive.google.com/drive/folders/1Fj5V5sIqJ7fo9AhKobMqcnaYDvQdc2Ys |
| Hela | Season 0 archive | Grim Lady: https://drive.google.com/drive/folders/149sh1LRCaPEPHu5F2QxxjZ9KNotkwe_g |

Original character archive: https://drive.google.com/drive/folders/1hs0dHZF3IQwmVT_tN44SstJXr1e9TiFA

Confirmed animation directories:
- Emma Frost MVP: https://drive.google.com/drive/folders/1oMD54zxRKtG6vP5TyYhawCPK4v6iM1SL
- Emma Frost emotes: https://drive.google.com/drive/folders/1MoZq1KrjCNfIgXysQ3MEq2t1neQ20ORi
- Luna Snow MVP: https://drive.google.com/drive/folders/1ClqRRaZcLeIz6pbqIcvfqoaTRxTBbsDe
- Invisible Woman MVP: https://drive.google.com/drive/folders/1Sz-YTUheci2sBWN9hQE5-e1zN-HQ7ScX
- Invisible Woman HeroDetails (including HoverIdle.psa and CardPose.psa): https://drive.google.com/drive/folders/1E34W-rA2G_V8CXPpW5zJOY8gX59U3LDK

Archive author documentation: https://docs.google.com/document/d/1wRDAv60yRVnfUY8MlDQS6QS7NEicaYT1iNHKUpU3bvM/edit and https://docs.google.com/document/d/1kILgW3g-XpZu2B7C2RuZ2PMHtnBS0TqXUpWf_xX15KU/edit

The uploaded Psylocke ZIP was inspected previously: 52 files, including 24 PNG, 23 JSON, 2 FBX, 2 PSKX and 1 PSK. This establishes asset types, not rig compatibility. The base character folders for Psylocke, Luna Snow and Invisible Woman did not expose obvious animation directories in the inspected listings. Emma Frost did. Update from PR #10 — the separate Season 7.5 Animations directory contains forward locomotion, stop and turn PSA files. The [rig and motion notes](living/README.md#private-gameplay-motion) describe the partial retarget and limits on character attribution. Do not assume the archive contains every game animation.

## 7. Asset preparation pipeline

1. Establish rights and private storage. Record source URL, character ID, costume ID, file hashes, license status and provenance in a manifest. Never commit restricted raw assets to public GitHub.
2. Inspect FBX first where available. Use a compatible PSK/PSKX importer if necessary; import PSA clips as Blender actions. Record importer version and errors. Do not apply transforms destructively before inspecting animation compatibility.
3. Audit bone names, hierarchy, rest transforms, bind poses, coordinate axes, scale, root motion, deform bones, facial controls, morph targets, material slots and weights. Compare base character and costume skeletons. Matching names alone are insufficient.
4. Normalize to meters, consistent forward/up axes and a canonical humanoid mapping. Keep costume-specific accessory bones. Use rest-pose corrections and retargeting where required. Validate shoulders, wrists, hips, knees and feet visually.
5. Rebuild materials from actual texture semantics and JSON metadata. Determine channel packing rather than guessing. Color textures use sRGB; normal/roughness/metallic data use linear sampling. Test normal-map convention, transparency, hair cards, eye materials and stylized shading.
6. Extract usable animation segments from long emotes and MVP sequences; remove camera and weapon tracks unless needed. Identify looping clips, contacts, root displacement and event markers. Do not confuse a cinematic pose with a locomotion library.
7. Fill missing motions with properly licensed animation sources. Start with idle, walk, turn, stop, reach and gesture. Retarget and bake at a suitable sample rate; test for foot sliding and joint deformation.
8. Export GLB with skinning, morph targets where available and named animation clips. Separate large optional clip libraries where practical. Validate glTF, compress textures, create mobile LODs and check actual browser loading.
9. Test one character in a dedicated viewer before importing into Living Desk. Capture front, side and back views, idle, walk, reach and skin swap. Reject broken weights, missing textures, inverted normals and incompatible clips.

Proposed private manifest fields: `characterId`, `skinId`, `sourceUrl`, `licenseStatus`, `rigSignature`, `modelUrl`, `textureBudgetBytes`, `boneMap`, `clipMap`, `morphMap`, `accessoryBones`, `lods`, `validationStatus`. Use checksums for reproducibility. No fabricated bone names or animation filenames.

## 8. Animation architecture: make characters feel alive

Use a layered system, not an LLM generating joint rotations every frame.

**Layer A — locomotion:** idle/walk/run/turn blend tree, speed-matched playback, acceleration/deceleration, turn-in-place, root-motion policy. Begin with in-place clips and a controlled root transform; do not apply root motion twice. Use a nav graph for the small room before introducing a full navigation mesh.

**Layer B — upper body:** masked gestures, pointing, reaching, carrying, inspecting, typing. Blend over locomotion without destroying foot placement. Use clip transitions with easing and explicit interrupt rules.

**Layer C — procedural correction:** two-bone IK for arms and legs, foot contacts, ground alignment, gaze, head aim, wrist alignment, pelvis compensation and reach limits. Apply corrections after the base pose. Use stable pole vectors, joint limits and smoothing. Avoid fighting the animation mixer.

**Layer D — face:** blink scheduling, saccades, gaze targets, expressions, visemes and lip sync if rig supports them. Map actual morph names or facial bones. If absent, implement only supported controls and report the limitation. Avoid random full-face expressions every frame.

**Layer E — secondary motion:** damped spring bones for hair and accessories, constrained cloth approximations, collision proxies. Full cloth simulation is optional and should be justified by profiling.

**Layer F — cinematic clips:** use original emotes/MVP motions for rare, context-appropriate actions. They must not interrupt urgent warnings or lock the user out of the dashboard.

Motion matching is a later upgrade requiring a sufficiently rich labeled locomotion dataset. Do not promise it from a handful of MVP clips. The first quality target is excellent blend trees plus IK, contact handling and believable timing.

### Required animation contract

Each clip entry records semantic name, duration, loop flag, root-motion mode, compatible rig signature, contact markers, interrupt windows and optional bone mask. Missing clips have explicit fallback behavior. Suggested semantic names: `idle_neutral`, `idle_shift`, `walk_forward`, `turn_left`, `turn_right`, `stop`, `reach`, `point`, `inspect`, `talk`, `listen`, `sit`, `stand`, `celebrate`, `alert`. These are requirements, not confirmed archive filenames.

### Skin switching

Keep identity, memory, goals and behavior separate from visual assets. Swap only when safe, preload the target, preserve root transform, map the current animation phase if compatible and release old GPU resources. If skeleton signatures differ, instantiate a compatible rig and retarget clips. Test costume-specific hair and accessory bones separately.

## 9. Autonomous intelligence and action scheduling

Use a hierarchical finite-state machine plus utility scoring. Core states: idle, navigate, orient, reach, manipulate, inspect, report, listen, recover. Every action has preconditions, expected duration, target, resource reservations, completion criteria, cancellation rules and timeout. Urgent events preempt idle behavior but do not teleport characters or leave objects stuck in their hands.

Each agent tracks current goal, task queue, location, attention target, confidence, mood, social context, cooldowns and bounded recent memory. Personality influences timing and gestures, never financial risk policy. Use seeded randomness in tests. Prevent endless repetitive loops by tracking recently used actions and allowing purposeful rest.

Example utility: `priority + relevance + novelty - travelCost - repetitionPenalty - interruptionCost`. Clamp inputs and use deterministic tie-breaking. The scheduler selects valid tasks at roughly 2–5 Hz, while locomotion and pose interpolation update every rendered frame. An optional LLM can produce high-level intentions or dialogue on meaningful events; validate its structured output against an allowlist. No per-frame LLM calls. No untrusted text becomes executable code.

Example intention (illustrative):
```json
{"agentId":"ruby","action":"inspect_station","targetId":"momentum","priority":0.8,"reason":"new simulated momentum signal","ttlMs":15000}
```

Use a local blackboard/event bus for shared information. Agents can claim tasks and station slots, exchange findings, acknowledge alerts and hand off objects. Avoid crowding through separation steering and reservation rules. An agent that cannot reach a target must retry with a bounded fallback, not oscillate forever.

## 10. Physical dashboard interactions

Represent each interactive chart as a scene object with a stable ID, semantic action, transform, interaction anchors and accessibility equivalent. Use picking for user selection. The agent approaches an interaction pose, aligns its torso, looks at the target, reaches via IK, then triggers an allowlisted UI action at the contact marker. For grabbing, attach a visual proxy to a hand socket while maintaining its world transform, animate the move, snap to a valid dock and release. Maintain object ownership and prevent two agents grabbing the same object. On cancellation, release or restore it safely.

Keep the authoritative chart data in the application store, not in a mesh. The 3D panel is a presentation of that data. Important controls must also exist as ordinary accessible HTML. A user can override camera movement, dismiss an animation, disable characters or operate the dashboard directly. Characters should not block essential information.

## 11. Oracle integration and financial safety

Oracle remains the sole trade executor. Scouts produce observations and ranked candidates only. The character layer is a read-only visualization and interaction system for market intelligence. Its action allowlist includes inspect, display, highlight, navigate, report and acknowledge; no buy/sell, withdrawal or signing operations. Even an LLM-generated instruction cannot bypass this boundary.

Historical research context: the small Solana trader used approximately $11 capital, $1.70 positions, at most two open positions, SOL-quoted token screening, liquidity/volume/age checks, authority checks, holder concentration, sell simulation and momentum entry rules. Exits included a stop, partial profit-taking, trailing stop and time limit. A separate BTC/ETH spot trader was also discussed. These are historical constraints, not verified current settings or investment recommendations. Do not change trading parameters as part of the visual project. The existing executor's actual configuration must be inspected separately with explicit authorization.

Suggested event envelope:
```json
{"version":1,"id":"evt-001","type":"market.signal","timestamp":"2026-12-19T00:00:00Z","source":"oracle-sim","mode":"simulation","payload":{"symbol":"DEMO","score":0.72}}
```

Support schema validation, event IDs, deduplication, bounded queues, timestamps, stale-data indicators, reconnect with backoff and snapshot recovery. Treat all remote text as untrusted. Clearly distinguish simulation from live data. A private authenticated gateway may later relay sanitized market and execution events. Do not expose private backend ports, API keys or wallet material through GitHub Pages. Use TLS, restricted origins, authentication, server-side secrets and least privilege. Test with synthetic events and paper trading only. If the backend is disconnected, show offline/stale state rather than inventing live results.

## 12. Proposed repository structure

```text
README.md
index.html                    # existing V0.1 until migration
package.json
src/
  main.ts
  scene/SceneController.ts
  scene/StationRegistry.ts
  scene/AssetManager.ts
  animation/RigAdapter.ts
  animation/AnimationController.ts
  animation/IKSolver.ts
  animation/FaceController.ts
  agents/AgentController.ts
  agents/ActionScheduler.ts
  agents/Navigation.ts
  agents/Blackboard.ts
  interaction/InteractionController.ts
  events/EventBus.ts
  events/EventSchema.ts
  market/SimulationFeed.ts
  market/ReadOnlyGateway.ts
  ui/Dashboard.ts
  ui/Accessibility.ts
  config/agents.ts
public/
  assets/                     # licensed public-safe assets only
  manifests/
tests/
  unit/
  e2e/
tools/
  asset_audit.py
  blender_export.py
  validate-assets.mjs
docs/
  ARCHITECTURE.md
  ASSET_PIPELINE.md
  TEST_REPORT.md
  CHANGELOG.md
.github/workflows/
  ci.yml
  pages.yml
```

This is a proposed target, not the current repository structure. Keep the single-file prototype working until modular replacement passes tests. Use relative asset paths or the correct GitHub Pages base path. Pin dependencies and commit the lockfile. Avoid introducing a framework solely for aesthetics.

## 13. Performance and visual quality

Target 60 FPS on a capable desktop and a stable 30 FPS or better on the owner's phone, subject to measurement. Use adaptive resolution, mobile LODs, compressed textures, capped active agents, frustum culling, pooled effects, limited dynamic shadows and reduced postprocessing. Start with one detailed character and profile before adding four. Initial provisional mobile budgets: one hero model around 50k–100k triangles, 1K–2K textures where suitable, limited shadow casters, and a compressed initial download preferably below 15 MB. These are starting budgets, not guarantees. Measure actual GPU memory, frame times and thermal behavior; adjust to device capability.

Visual direction: dark futuristic room, readable cyan telemetry, distinct character accent colors, holographic panels, restrained bloom, coherent key/fill/rim lighting and consistent scale. Avoid excessive particles, screen shake, camera cuts and UI clutter. Preserve chart readability. Use physically plausible contacts and deliberate transitions before adding spectacle. Offer reduced-motion, low-quality and dashboard-only modes. Pause expensive rendering when the page is hidden. Dispose meshes, textures, animation groups and event listeners on unload or replacement.

## 14. Development roadmap and acceptance gates

| Phase | Deliverable | Acceptance gate |
|---|---|---|
| 0 | Deploy existing V0.1 | iPhone loads page; controls work; no uncaught errors; simulation label visible |
| 1 | Modular runtime and tests | Build reproducible; deterministic state transitions; no stuck agents; event schema validated |
| 2 | Licensed rigged humanoid viewer | One GLB loads with correct materials and plays idle/walk; actual FPS recorded |
| 3 | Asset pipeline | One authorized character/skin audited, converted and validated; provenance recorded |
| 4 | Natural locomotion | Smooth start/stop/turn, foot contact, obstacle avoidance; no teleporting or visible severe sliding |
| 5 | Physical interaction | Agent reaches, grabs, moves and releases a chart; cancellation restores safe state |
| 6 | Expression and social behavior | Gaze, blink, supported facial controls, agent handoffs and non-repetitive idle behavior |
| 7 | Multi-character and skin switching | Four agents cooperate; skin swaps preserve identity; measured mobile performance |
| 8 | Read-only Oracle integration | Authenticated sanitized events; stale/reconnect handling; zero execution permissions |
| 9 | Cinematic polish | Quality tiers, lighting, accessibility, long-session stability and owner review |

Do not skip gates. If a rig or license blocks phase 3, continue with an original or appropriately licensed humanoid. Do not wait for perfect assets to develop the engine.

## 15. Test plan

- Unit: state transitions, timeout recovery, utility scoring, task reservations, deduplication, schema rejection, clip fallback, no execution actions.
- Integration: simulated momentum/risk events trigger appropriate agent tasks; conflicting tasks resolve; object ownership remains consistent; disconnect/reconnect does not duplicate events.
- Graphics: verify material maps, bone orientation, rest pose, animation looping, foot contacts, hand alignment, skin swaps, memory disposal and camera bounds.
- Mobile: Safari on the actual iPhone; portrait and landscape; touch camera; readable text; slow network; background/foreground; reduced motion; sustained thermal behavior.
- Performance: report median and 95th percentile frame time, load time, asset bytes, draw calls and active agents. Compare before/after optimizations on the same device.
- Security: repository secret scan; no private assets published; no real exchange calls; malicious event text rejected or escaped; read-only gateway permissions verified.
- Regression: keep dashboard controls functional when character assets fail to load. Provide a 2D fallback if WebGL is unavailable.

## 16. Immediate phone-only workflow

1. Commit the existing `index.html` and this README to the new GitHub repository. Enable GitHub Pages from the appropriate branch/root or Actions workflow. Confirm the deployed URL.
2. Give Gemini the repository URL, README and actual `index.html` if it cannot read the repo directly. Ask it to audit V0.1 before rewriting anything.
3. Run the site on iPhone and capture screenshots, errors and behavior. Do not use the old Oracle site as a test target.
4. Have Gemini produce a small patch for the highest-priority defect or improvement. Commit it separately and verify deployment. Repeat.
5. Use an appropriately licensed sample GLB to prove real skeletal animation in the browser. Only then begin the private Marvel asset conversion workflow when a suitable desktop/cloud environment and rights are available.

### First assignment for Gemini

Inspect the current repository and this specification. Deliver a concrete V0.1 audit, dependency and deployment check, and the smallest working patch that improves autonomous behavior and mobile reliability. Then propose the exact files needed for a licensed GLB viewer and modular animation controller. Do not claim to have accessed the repository, downloaded Drive assets, run Blender, tested Safari or deployed changes unless your tools actually performed those actions. If you cannot edit GitHub directly, return complete replacement files or a concise patch and phone-friendly commit instructions. Keep all market data simulated. Do not introduce paid services or publish restricted assets.

## 17. Definition of success

A user opens Oracle X on their phone and sees a responsive, useful trading dashboard inhabited by expressive, independently behaving 3D characters. They can observe a character notice an event, walk naturally to a station, look at the relevant data, reach and manipulate a panel, communicate a finding, and return to another meaningful activity. The system remains stable when assets fail, data disconnects or multiple agents compete for attention. The characters are not responsible for executing trades. Visual quality, animation quality, security and performance are measured and iteratively improved rather than merely promised.

## Local director and wardrobe

Open Director on the dashboard. Select a camera preset or type a command such as
`side profile`, `group orbit low` or `jacket off`. Commands use the followed
operator or the first operator. Touching or dragging the canvas pauses tracking
for nine seconds. Exit / Restore returns the camera immediately. Outfit changes
wait for any active hand contact and model load. Less motion exits the director.

Use Node 22+ from the repository root. Only model conversion needs npm packages.
Keep source files outside Git, for example in `private-assets/source/`. Use
extracted, compatible single-skin GLB or PSKX files with their diffuse textures
and optional maps.json alongside them. Archives and game packages need separate
extraction. Inspect the matches in private-catalog.json before building.

```sh
npm install --no-save --package-lock=false three@0.170.0 sharp@0.33.5 meshoptimizer@0.22
node tools/ingest-collection.cjs private-assets/source private-catalog.json
node tools/prepare-collection.cjs private-catalog.json private-assets/source
node tools/serve-local.cjs 8080
```

Open http://127.0.0.1:8080/ and choose a look in Wardrobe. The local server
loads the generated private-assets/desk-private.js when present. Append
`--force` to the preparation command after replacing a file in place. Failed
conversions are reported separately. Audio files are indexed without transcoding.
Keep the entire private-assets directory and manifest out of deployments and Git.
