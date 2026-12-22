# Living Desk runtime and validation

The implementation builds on [PR 13](https://github.com/cas1111199999/oracle-x-living-desk/pull/13). The relevant handoffs are [architecture](https://github.com/cas1111199999/oracle-x-living-desk/pull/10#issuecomment-7924867575), [integration](https://github.com/cas1111199999/oracle-x-living-desk/pull/10#issuecomment-7924905667), [research](https://github.com/cas1111199999/oracle-x-living-desk/pull/11#issuecomment-7924868053) and [local collection](https://github.com/cas1111199999/oracle-x-living-desk/pull/13#issuecomment-7924906137). Simulation custody stays with the coordinator. Stage contacts cannot generate receipts, modify the scoring model or place orders.

## Running locally

Follow [the setup instructions](../living/README.md#local-wardrobe-and-director-pr-13-integration). Copy both Babylon 9.40.0 scripts into the ignored .runtime directory for reproducible offline playback. The generic static preview can otherwise use a floating CDN build. In two terminals run the following commands separately.

```sh
node tools/serve-local.cjs
node tools/director-sidecar.cjs
```

Visit http://127.0.0.1:8080/ and use Goon Mode. The first process serves an allowlist of UI scripts and compiled media. The second is optional. Both bind IPv4 loopback. Only the default UI port is on the socket origin allowlist. To use the speech endpoint install FFmpeg with the flite source filter and the slt voice. Check with `ffmpeg -hide_banner -h filter=flite`. Missing audio support leaves the text interface available.

Select the performer before choosing a stage. The loader prefers a matching variant. Separate material or mesh names cloth_layer_1 through cloth_layer_4 allow independent outerwear, main outfit and two inner sections. An unsplit third layer cannot produce an intermediate fourth look. No underlying geometry is fabricated. The original asset container remains detached until restore. This trades temporary memory for instant rollback. Exit, Escape and tab hiding invalidate pending loads, release temporary props and animations, stop audio capture and restore the original selection. Voice input requires a locally installed speech recognition provider. Mic off is a separate opt-in interruption control.

The private compiler processes one input at a time. The normal path uses Three and meshoptimizer. Set DESK_FULL_GEOMETRY=1 for the pinned Babylon math backend with all source triangles retained. This mode needs sharp and both pinned renderer files. The compiler's 64 MiB per model cap still applies. Use simplification for larger rigs.

One directory containing Walk_Fwd_C.psa and Run_Fwd_C.psa can also include Stop_Fwd_C.psa, Turn_L90_C.psa and Turn_R90_C.psa. A unique matching set becomes the catalog's motion field. The browser validates each track before selecting Game walk. Multiple candidate folders require explicit selection through Load motion. Partial transition sets leave the two cycles enabled.

The compiler creates a data-only JSON catalog, a local bootstrap script and an unserved ingestion report. Source paths and conversion errors belong only in that report. Input must already be extracted. A PSKX plus sibling Textures folder is a useful layout. Keep the whole source collection outside the checkout or under private-assets/inbox. A remote phone catalog uses HTTPS, CORS and its own media origin. This does not expose the workstation, TTS or sidecar to a LAN. Do not publish private manifests, binary models, maps, audio, credentials or recorded frames to the repository.

## Pose and contact order

Each simulation substep advances the planner, syncs controls, applies desk IK, samples stage controls and then applies recovery and secondary motion. The render loop limits substeps to 50 ms. Source clips and the gait oscillator share a wrapped 32-sample phase. The solver rolls an ankle target about a heel or forefoot pivot before solving the knee. The planted world anchor stays fixed. The compiler mirrors left and right source labels. Toe rotation uses the contralateral src_ball suffix. Missing joints cannot supply toe deformation. The five spine sections distribute the delayed wave and cancel the parent driver at the base. Chain roots use analytical, critically damped springs with clamped acceleration, yaw and travel. After spring motion, [secondary contact](../living/secondary-contact.js) constrains linear hair and fabric strands against up to ten moving capsules spanning the torso, head, shoulders, arms, hips and thighs.

For each eligible link of length 22–300 mm, the solver samples its midpoint and tip. At bind, it limits the radius for each sample to the smaller of the capsule plus 8 mm and the authored distance minus 2 mm, clamped at zero. At runtime it finds the closest point on each capsule axis and transforms that point into the current joint frame. Given sample reach r, center distance d and allowed clearance R, the maximum dot product of the link direction and center direction is (r²+d²−R²)/(2rd). The nearest tangent direction preserves length. The rotation decays by exp(−20 Δt) before each solve. Reduced motion clears that history.

The pass assumes metre-scale joints with unit scale. It skips shared forks, does one parent-first sweep and caps each correction at 0.34 radians to limit kinks. The private Chromium test exercised 40 links for 180 frames and reached this cap. The moving-obstacle regression checks sample clearance and fixed length at 20, 30, 60 and 120 Hz. Intersecting constraints, unsampled geometry and fast motion can still cause clipping. No vertex-level cloth or continuous collision detection runs here.

[Dead blending](https://theorangeduck.com/page/dead-blending) predicts the outgoing pose from the last two displayed local quaternions. Form the relative quaternion inverse(q0) times q1, choose its positive-w hemisphere and cap angular speed at 10 radians/s. Extrapolate by the integrated decay (1-exp(-14t))/14. Slerp the result toward the current incoming pose with 10u³-15u⁴+6u⁵ over 280 ms. A second interruption starts from the actual composite samples. State, walk style, motion accent, director stream and stage changes participate. A contact lock wins immediately. Roots and constrained leg positions belong to navigation and the planted-foot solver. This is a rotation-space dead blend on the control skeleton. It does not extrapolate arbitrary world transforms, equipment tracks or shape weights.

Pair and group dance 2, 3 or 4 allocate marks relative to one StageAnchor. Walk to the marks and face each other before starting [masked AnimationGroups](https://doc.babylonjs.com/lite/typedoc/interfaces/AnimationGroupMask/). The groups are paused and seek to from + (to-from) times masterFrame/180. A common fractional 60 Hz clock avoids drift across dissimilar clip ranges. The bundled gesture keys drive the left arm. Each right arm solves toward the pair midpoint, 65 mm below the lower measured shoulder. Contact feedback requires both measured palms within 35 mm of the goal during the full-weight interval. A third unpaired member gestures. Walk timeout is 18 simulation seconds. Desk tasks take priority. For a sphere of radius R, fit distance is at least R/sin(min(horizontalFov,verticalFov)/2). The envelope includes 1.12 m around each root. Large accessories need extra calibration.

## Arrival and foot placement

The departure state ends 160 mm from the waypoint. Previously the swing foot aimed at the waypoint until that state changed, so the last target could jump back nearly the entire radius. Local walking now uses the same travel budget for braking, root integration and the landing prediction. The other arrival radii are 35 mm for a station, 40 mm for a stage mark and 12 mm for a relay. To cross the strict arrival test the goal is min(1 mm, 0.25 Δt² metres) inside the boundary. With braking acceleration a = 3 m/s², solve d = v²/(2a) + v Δt/2 for v, then cap by pace, steering and available travel. Collision avoidance and forced task cancellation can still interrupt that profile.

A resting support foot skips heel roll-down until a swing has really landed. The first 13% of swing eases into the lift curve. A common fraction limits pitch change to 5 rad/s at the ankle and 5.5 rad/s at the ball before recomputing the pivot. The limits apply to a continuous local walk. Less motion resets the offsets immediately.

[The browser probe](../tests/arrival-probe.cjs) drives an isolated actor along three legs with two turns. It samples the linked Babylon foot transforms and projects each frame's world displacement onto the negative current heading. The table records the worst backward component of either ankle across the route, **including swing**. This measures reversals during arrival. It is distinct from sliding at a planted contact. The baseline was 4451f16. The same private rig, five-take motion pack and 1.145 m/s walking speed were used in both runs.

| Simulation rate | Previous peak per step | Updated peak per step |
| --- | ---: | ---: |
| 20 Hz | 57.88 mm | 4.62 mm |
| 30 Hz | 125.86 mm | 3.24 mm |
| 60 Hz | 118.89 mm | 1.31 mm |
| 120 Hz | 126.57 mm | 0.68 mm |

These are fixed-step simulation measurements in Chromium with Babylon 9.40.0. The public fixture exercises the same path at 1.025 m/s. The regression requires backward speed below 0.20 m/s, deceleration below 6.1 m/s² and ankle position within 0.1 mm of the IK target. It checks that the final stop reaches the intended boundary. Rendering at these frame rates on physical phones remains unverified.

## Skinning and surfaces

Babylon 9.40.0 Skeleton.prepare and _computeTransformMatrices were inspected in the pinned bundle. The joint palette uses hierarchical world transforms and inverse bind corrections. getTransformMatrices(mesh) contained a Float32Array of 16 values per bone plus one identity. The public 16-bone palette used 1,088 bytes. A private 365-bone rig used 23,424 bytes. Both reported GPU skinning, texture matrices, texture type 1 (FLOAT) and high precision shader support in WebGL Chromium. These are observations about that path. They cannot certify a vendor shader compiler, WebGPU f16, mobile thermal behavior or dual-quaternion skinning. Binary16 spacing at a world coordinate near 4 m is about 3.9 mm. Keep transforms local and compare weighted wrist and sole vertices against the Float32 path on each phone before enabling any reduced precision. See [Babylon skeletons](https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/mesh/bonesSkeletons.md).

ActorX MRPHINFO and MRPHDATA associate sparse point corrections with every wedge at UV seams. Convert centimeters to meters for position deltas only. Remap retained vertices and all dense position, normal and tangent targets by the identical index map. A local source produced 28 body correctives. These are preserved for authored drivers. There is no inferred training set or assumption that these are speech targets. The single-mesh adapter rejects sparse glTF accessors and nonstandard bind layouts. Test the actual per-costume weights and simplification ratio before release.

A maps.json entry uses the exact material name. This example shows optional fields for a matching asset.

```json
{
  "Head": {"file":"head.png","normal":"head_n.png","flipGreen":true,"normalScale":0.65,"orm":"head_orm.png","occlusionStrength":0.32,"wrinkle":"wrinkle_n.png"},
  "Eyes_03": {"cornea":true,"opacity":0.09},
  "Hair": {"file":"hair.png","mask":"coverage.png","channel":0,"cutoff":0.34}
}
```

DirectX normals invert green once during conversion. Use flipGreen false for OpenGL normals. Linear ORM reads occlusion, roughness and metalness from red, green and blue. Hair uses alpha testing to avoid sorted transparent card artifacts. Eyes_03 needs separate authored geometry. Its translucent pass disables depth writes, uses 1.376 IOR and 0.095 roughness. These values are starting points for a surface highlight. No ray-traced refraction or per-eye optical calibration is claimed.

The face adapter maps fractional smile, cheek raise, brow lowering, brow elevation, squint, blink and lip rounding to matching morph names and linked controls. Squint tapers to zero during closure. Head turn and pitch drive optional SCM and platysma joints. Lid depth follows the difference of two square roots of r²-y² in lid-parent space, with a 12 mm sphere and 3 mm travel cap. [Measured eyelid motion](https://la.disneyresearch.com/wp-content/uploads/Detailed-Spatio-Temporal-Reconstruction-of-Eyelids-Paper.pdf) is more complex. This constrained arc is a pose correction, not a subject-specific fit. UV skin receives low-pass albedo modulation. Optional wrinkle normals pack X into alpha and Y into green as required by the pinned detail shader. Only supplied, UV-aligned maps can create wrinkles. Check neutral pose, blink, smile and combined excursions against the source rig.

## Speech and interruption

POST /speech accepts same-origin application/json with a text string up to 400 characters. The server passes filtered text directly to FFmpeg without a shell. Response is mono signed little-endian PCM at 24 kHz. The browser carries split samples across chunks and schedules buffers against AudioContext.currentTime. Play voice cycles through the focused hero's playable bank. Use play voice 2 to select a particular entry. A speech command such as “say ready for the next event” and bank playback both use the same analyzer. The Web Speech fallback in a static briefing has no access to the synthesizer PCM and uses boundary timing.

The [AudioWorklet processor](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletProcessor/process) consumes actual block lengths. It retains a 20 ms Hann window across calls, pre-emphasizes samples and evaluates 20 Goertzel bands. Low and middle peaks estimate vowel articulation. High-band dominance identifies sibilants. Smoothed open, spread and round values are continuous. AA, EE, OU, SS and rest are coarse viseme classes. This does not transcribe phonemes or distinguish silent lip closures reliably. Speaker calibration with labeled clips would be required for a learned classifier, as illustrated by [wLipSync](https://github.com/mrxz/wLipSync). The optional microphone uses three successive windows above RMS 0.025 to interrupt playback. Input goes to a muted monitor. It is neither recorded nor sent to the sidecar. Test headphones, noisy rooms, real permissions and echo cancellation separately.

## Director protocol

The browser connects explicitly to ws://localhost:8765/director. Commands are JSON text frames. A typical request is shown below.

```json
{"type":"user_utterance","active":true,"focusedOperator":"ruby","text":"nod","heat":0}
```

* Tier 0 handles stage, camera, timer, pair, voice and spawn orb or spawn cube in the UI without a server. Exit always works offline.
* Tier 1 handles explicit remember, recall, forget and mood commands. For example, mood 0.4 0.3 -0.2 sets pleasure, arousal and dominance in [-1,1]. The sidecar retains up to 32 short notes per operator plus the last PAD vector in private-assets/memory.json. Recall returns the latest note and PAD. Storage is plaintext, locally readable, replaced by rename and excluded from HTTP. Forget clears one operator. No passive transcript, vector search or model inference is enabled.
* Tier 2 accepts nod and create orb or create cube. Nod emits a timed quaternion stream for 700 ms. Prop creation returns a whitelisted primitive asynchronously. The scene creates a PBR mesh with a grip socket, a bounded settling movement and measured reach. Exit or a desk task cancels ownership. This is a deterministic procedural backend. It has no text-to-mesh model, arbitrary file access, remote code execution or Blender process.

```json
{"type":"motion","operator":"ruby","seq":23,"time":1797900000000,"pose":[["Head",0.08,0,0,0.996795]]}
```

Time is sender epoch milliseconds on the same device. Use fresh timestamps. The client checks ordered sequence numbers, finite near-unit XYZW rotations, permitted upper-body channels and a 50 ms age budget. It ignores expired data. The local server rejects binary control data and limits frames to 8 KiB. It skips writes above a [bufferedAmount](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/bufferedAmount) threshold of 32 KiB and disables [ws compression](https://github.com/websockets/ws/blob/master/README.md). A dedicated worker handles receive traffic. The pinned local build enables COOP and COEP. Each operator has a 4 KiB shared slot with an odd/even atomic version. A torn read is skipped. Fallback uses one outstanding message per operator and coalesces pending updates. Neither path tries to replay a backlog. There is no frequency or end-to-end latency guarantee.

## Reproducing the checks

Use Node 22 or newer, the pinned engine files and the dependencies listed in the README. The integration test starts temporary local services on ports 8080 and 8765. Stop any existing instances before running it. Its microphone input is a synthetic oscillator.

```sh
npx playwright install chromium
node --test tests/*.test.cjs
BABYLON_DIR=.runtime node tests/desk-browser.cjs
BABYLON_DIR=.runtime node tests/studio-browser.cjs
```

For an optional private run set RIG_FILE to a prepared file, SWAP_FILE to a second prepared look and MOTION_FILE to cycles.json. CHECK_DETAIL=1 additionally requires an enabled wrinkle map. Never attach private runs or images to public CI.

On a Chromium software-rendered 720×520 run, 26 public motion samples had median age 8 ms, p95 16 ms and maximum 36 ms at packet consumption. A second run with one private operator had 12 samples, median 8 ms, p95 16 ms and maximum 45 ms. Eleven frames applied fresh data in that run. These small, coalesced samples measure latest-packet age before rendering. They exclude dropped poses, speech onset, frame presentation and display scanout. A pre-worker run measured 55 ms median. Resource counts returned to baseline after the paired sequence. The full-detail path compiled a supplied 96,158-triangle ActorX model with 365 bones and 28 corrective targets. A private run indexed the rig, one test voice and five motion takes in one pass. The previous operator returned after an actual wardrobe replacement with the same 4 skeletons, 134 meshes, 60 materials, 54 textures, 443 transform nodes and zero animation groups. Its wrinkle input reused a normal map only to check routing. The first local socket test used the ws server bundled with Playwright. A repeat with npm ws 8.23.4 and the private rig measured 11 samples with median age 9 ms, p95 16 ms and maximum 46 ms. Verify all actual outfits, artist-supplied wrinkle maps, iOS WebKit and physical Android devices separately. The 168-ID test exercises catalog matching with fixtures. It does not certify 168 playable files.
