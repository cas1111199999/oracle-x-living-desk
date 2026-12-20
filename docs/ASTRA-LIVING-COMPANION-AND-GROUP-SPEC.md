# Oracle X Living Desk — Master Implementation Spec for 6.3 Astra

**Target Implementer:** 6.3 Astra / Codex / Engineering Contributors  
**Companion Doc:** Read [`docs/ANIMATION-FIDELITY-AND-STAGING-GUIDE.md`](./ANIMATION-FIDELITY-AND-STAGING-GUIDE.md) first for the 8 root-cause fixes in `tools/prepare-rig.cjs`, `living/stride.js`, `living/idle.js`, and `living/expression.js`, plus the curated animation source catalog.  
**Inspected Codebase Baseline:** `main` (`d5b79b4`), PR #10 (`work/3d-living-desk-integration` at `99dc9fc`), Babylon.js `9.40.0` (pinned in `.github/workflows/desk-checks.yml`).  
**Public Repo Boundary (Non-Negotiable):** Commit **engine code, schemas, tests, and docs only** to this GitHub Pages repository. Never commit extracted game meshes, textures, Wwise audio/voice models, paid mocap packs, or NSFW/explicit assets. All custom characters, props, voices, and animation `.glb` packs load exclusively from the user's local machine (`Load GLB`, private localhost catalog, or local `IndexedDB`).

---

## 1. Proven Open-Source Architectures to Learn From (How Others Built This)

Rather than reinventing real-time 3D AI companions from scratch, combine the proven architectural patterns from these production open-source projects:

| Reference Project | Repo / Stack | Proven Pattern to Adopt in Oracle X Living Desk |
| :--- | :--- | :--- |
| **TalkingHead + HeadAudio + MotionEngine** | `github.com/met4citizen/TalkingHead` & `met4citizen/HeadAudio` | **HeadAudio** runs an in-browser `AudioWorklet` using MFCC features + Gaussian prototypes to emit real-time Oculus viseme weights from *any* audio stream with **zero GPU cost**—meaning cloned character voices lip-sync live even without server-side Audio2Face. **MotionEngine** separates LLM intent ("lean in and tease") from low-level clip blending via a semantic motion layer. |
| **Project AIRI (`@proj-airi`)** | `github.com/moeru-ai/airi` | **Decoupled lip-sync driver (`wLipSync` WASM):** Keep audio analysis strictly model-neutral (outputs normalized vowel/viseme weights with winner selection, silence gating, and smoothing), then bind lightweight per-rig adapters (ARKit morphs vs. UE5 face bones vs. built-in visor). |
| **Open-LLM-VTuber** | `github.com/Open-LLM-VTuber/Open-LLM-VTuber` | **Full-duplex voice UX:** Local VAD (Voice Activity Detection) + barge-in interruption (when the user speaks mid-sentence, immediately stop current TTS playback, fade out the active talking gesture, and pivot attention to the user), plus multi-character turn-taking queues. |
| **PersonaPlex** | Open-source full-duplex Speech-to-Speech (Nov 2026) | Optional drop-in upgrade for natural human conversation: processes continuous audio streams jointly so characters can laugh, react, interrupt, and overlap naturally instead of waiting on rigid turn-based STT → LLM → TTS silence gaps. |
| **SillyTavern + Character Card Spec V2/V3** | `github.com/SillyTavern/SillyTavern` | **Persistent personality & Lorebooks (World Info):** Use structured Character Cards + keyword-triggered Lorebooks + episodic memory summaries + Group Chat activation rules so multiple characters maintain distinct voices, inside jokes, rivalries, and escalating flirty tension without drifting into generic assistant-speak. |
| **Babylon.js 9.40 Native Animation APIs** | `doc.babylonjs.com` (already pinned at `9.40.0`) | Use built-in **`AnimationGroup`** (`normalize`, `AnimationGroupMask`, `playOrder`, `enableBlending`, `blendingSpeed`, `weight`, `syncWith`, `AnimationEvent`, `AnimationGroup.MakeAnimationAdditive`) and **`RootMotionClip` / `RootMotionController`** instead of hand-rolling fragile manual bone loops for full-body dances and group scenes. |

---

## 2. Making Models Feel Like the Actual Game Characters

A character only feels authentic when **visuals, silhouette, movement physics, voice timbre, and facial acting** all reinforce the same identity.

### A. Visual & Rig Fidelity (Must Fix First)
Carry forward all 8 fixes from `ANIMATION-FIDELITY-AND-STAGING-GUIDE.md`:
1. **Native Proportions (`tools/prepare-rig.cjs`):** Stop squashing imported rigs into synthetic `.243 / .263 / .434 / .434` limb lengths and stop baking A-pose → I-pose vertex warps. Scale uniformly to real character height with feet grounded at `y = 0`, and compute rest-pose delta quaternions cleanly.
2. **Full Spine, Neck, Clavicle & Twist Chains:** Drive `spine_01..05` (20/25/25/30% distribution), `neck_01` + `head` (45/55%), `clavicle_l/r` (~30% of arm elevation), and forearm/upper-arm twist bones (`swing-twist` decomposition at 40–50%) so shoulders and forearms never pinch.
3. **Foot Roll + High-Heel Calibration:** Add 3-phase ankle/toe roll (`push-off → mid-swing → heel-strike` driving `src_ball_l/r`) and per-look `{ heelPitchOffset, soleHeightOffset }`.
4. **Full UE5 Material Pipeline:** Read `MI_*.json` to preserve PNG/WebP alpha masks (`_M`) for hair cards/lashes (`alphaMode: "MASK"`), flip DirectX normal map green channels (`255 - G`) into glTF OpenGL space (`_N`), wire `ORM` maps (`R=AO, G=Roughness, B=Metallic`), and remove the flat `0.4` emissive wash so rim lighting sculpts curves and fabric sheen.
5. **Hero Signature Idles & Emotes:** Support full-body playback of native character `.psa` / Blender-retargeted lobby idles and MVP emotes without the `0.10–0.21 rad` clamps currently in `tools/prepare-idle.cjs`.

### B. Authentic Game-Character Voice Extraction & Local Cloning Pipeline
*(Runs strictly on the user's private local PC; never upload extracted game audio or voice weights to GitHub.)*

1. **Audio Extraction (Marvel Rivals Wwise Banks):**
   * Use **`FModel`** (configured with the current Marvel Rivals `.usmap` mapping and AES key) alongside **`XzoundWave`** (by XzantGaming, creator of `UAssetToolRivals`, superseding `soundKit_MR` for faster extraction) — or fallback to `soundKit_MR` / `BNKTool` + `vgmstream` to unpack `.bnk`/`.wem` files to `.wav`.
   * Curate **30–60 seconds of clean, calm, conversational lobby/banter lines** per character (exclude combat yells, heavy reverb, and overlapping SFX). Normalize to `-16 LUFS`, mono, 44.1/48 kHz.
2. **Recommended Local Voice Cloning Stack (2026):**
   * **Tier 1 — Fast Real-Time Streaming (Zero-Shot, under 400 ms TTFA):**
     * **Qwen3-TTS 1.7B** (Apache 2.0, clones from 3–10s, runs locally via GGUF/GPU, strong inflection).
     * **Zonos / IndexTTS 2** (explicit emotion/prosody conditioning sliders: teasing, breathy, playful, amused, whispering).
   * **Tier 2 — Highest Realism & Acting Range (LoRA / Voice Conversion):**
     * **VoxCPM / VoxCPM2** (48 kHz native output + lightweight LoRA fine-tuning on 5–10 minutes of extracted lines).
     * **Hybrid Expressive TTS + RVC v2 Pass:** Generate ultra-expressive whispered/flirty/laughing performance with an expressive base TTS (or live actor reference), then convert vocal timbre through a character-specific **RVC v2** model trained on that character's clean WAV dataset. This preserves breathiness, sighs, giggles, and vocal fry that zero-shot TTS often flattens.
3. **Real-Time Lip-Sync & Dual Facial Rig Driver (`living/lipsync.js`):**
   * **Audio → Viseme Front-End (Model-Neutral):**
     * *Default (Zero-GPU / Instant):* Run **`HeadAudio` (`AudioWorklet`)** or **`wLipSync` (WASM)** directly on the WebAudio playback node of the incoming TTS stream to produce smoothed 15-viseme Oculus weights (`sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, ih, oh, ou`) + RMS energy + pitch contour every frame.
     * *High-Fidelity Optional Upgrade:* Stream 52 ARKit blendshape frames alongside audio chunks from local `dlp3d-ai/audio2face` over WebSocket.
   * **Rig-Specific Back-End Adapters:**
     * *Blendshape Rigs (DAZ / VRoid / ARKit-baked GLBs):* Write weights directly to `mesh.morphTargetManager` targets (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthSmileLeft/Right`, `browInnerUp`, `eyeSquintLeft/Right`, `cheekSquintLeft/Right`) layered on top of baseline mood expression.
     * *Bone-Only UE5 Facial Rigs (Marvel Rivals native rigs):* Map viseme + mood vectors cleanly to native facial bones discovered by regex/alias table:
       * `jawOpen` → `src_jaw` / `src_FACIAL_C_Jaw` local pitch rotation (`0 → 0.24 rad`).
       * `mouthSmile` / `mouthFunnel` → `src_lip_corner_l/r`, `src_lip_upper_*`, `src_lip_lower_*` additive local translation/rotation offsets (clamped tightly to ±0.012 m / ±0.25 rad so lips never tear).
       * `eyeBlink` + `eyeSquint` → `src_l_eye_blink` / `src_r_eye_blink` (already partially wired in `living/expression.js`).
       * `brow` expression → `src_brow_inner_l/r`, `src_brow_outer_l/r` subtle lifts during questions, smirks, and teasing lines.

---

## 3. Making Them Feel Like Real People With Extremely Flirty Personalities

Even with a great LLM and cloned voice, 3D characters feel dead if they freeze between lines or talk like generic chatbots. Build **two tightly coupled layers**: a **60 FPS Autonomous Presence Engine** in Babylon.js and a **Multi-Agent Personality & Memory Engine** on the local Director server.

### A. The 60 FPS "Human Illusion" Layer (`living/presence.js`)
Runs continuously on every character, completely independent of LLM latency, and cleanly yields to active relay IK (`DeskRelays`) or `reducedMotion`:

1. **Saccadic Eye Darts & "Caught Looking" Behavior:**
   * Real people never stare motionless. Run a stochastic micro-saccade timer (`0.6–2.4s`) shifting eye target slightly between camera lens (left/right eye micro-offsets), nearby operators, and downward glances.
   * **Camera-Zone Awareness:** Compute where the user's camera is relative to the character's facing vector (`front`, `side`, `behind`, `low_upward`, `close_face`).
     * If the user orbits behind or tilts low (`beta > 1.65`) for > 1.8 seconds, emit a `camera_gaze_event` (`{ zone: "low_rear", duration }`) to the Director AND immediately trigger a local over-the-shoulder glance back, subtle hip pop, and slow smirk—so she reacts *instantly* before the LLM even finishes speaking a flirty line like *"Enjoying the view back there?"*
2. **Dynamic Breathing & Arousal/Heat Physiology:**
   * Drive chest expansion (`spine_03` / `spine_04` pitch + subtle clavicle rise) from a continuous `heat` scalar (`0.0` composed → `1.0` flustered/breathless):
     * Low heat: `0.24 Hz` slow, steady poise.
     * High heat: `0.42 Hz` deeper, faster chest rise, slight head tilt, softer eyelid droop (`half-lidded gaze`: resting blink offset `0.18–0.28`), and heightened lip-parting (`jawOpen` baseline `0.06`).
3. **Proximity & Social Awareness Between Characters:**
   * When another operator passes within `1.4 m` (or joins a group pose), bias gaze briefly toward her, shift weight smoothly, and expose `nearbyOperators` in the scene snapshot sent to the Director LLM so characters naturally comment on each other.
4. **Native Secondary Physics (`living/expression.js` Upgrade):**
   * Auto-discover bone chains matching `/hair|ponytail|bang|braid|skirt|cape|coat|ribbon|strap|breast|chest|pec|glute|butt/i` on `src_*` skeletons.
   * Drive each chain with per-axis damped harmonic springs fed by root yaw velocity, linear acceleration, and pelvis vertical acceleration (`d²y/dt²`), with strict angular clamping so soft-body bounce and hair sway look natural at 20/30/60 Hz.

### B. Multi-Agent Flirty Personality & Memory Architecture (Local Director Server)
Adopt **Character Card Spec V3 + Lorebooks + Shared Room Transcript + Episodic Memory** so each character has an unmistakable human voice and chemistry with the rest of the roster:

1. **Distinct Flirty Archetypes (Zero Cloned Voices):**
   * **Diamond (e.g., Emma Frost / Ice-Queen Luxury):** Composed, aristocratic, effortlessly dominant, razor-sharp wit, slow sultry cadence, loves commanding attention and making the user earn every second.
   * **Ruby (e.g., Bold / Playful Bratty Flirt):** High-energy, cheeky, teasing, loves breaking tension with quick laughs, dramatic poses, and playful dares.
   * **Emerald (e.g., Sultry Slow-Burn Confidante):** Warm, husky, observant, intensely personal—notices small details, leans in close, speaks softly with lingering eye contact.
   * **Amethyst (e.g., Mischievous / Affectionate Show-Off):** Curious, playful, eager to impress, loves whispering secrets, pulling the other girls into group dares, and hyping up the vibe.
2. **Human Conversational Realism Rules (System Prompt & Runtime Design):**
   * **Short, Spoken Cadence:** Enforce concise, natural spoken lines (1–3 punchy sentences per turn) with contractions, pauses (`...`), playful sighs, and direct reactions—never essays or robotic bullet points.
   * **Anti-Assistant Guardrails:** Strip robotic phrases ("How can I assist you?", "Certainly!", "As an AI"). Characters have moods, preferences, playful jealousy when you focus on another operator too long, and initiative—they will suggest poses, props, or group routines on their own if you go quiet for 15–25s.
   * **Three-Tier Memory:**
     1. *Rolling Working Memory:* Last 20–30 turns of the shared room conversation (tagged with speaker, physical state, stripped layers, active props).
     2. *Lorebook / Keyword Triggers:* Inject specific character relationship dynamics, favorite nicknames, pet peeves, and in-character game lore only when relevant keywords appear.
     3. *Persistent Episodic Memory (Local SQLite / JSON):* Saves user preferences (favorite angles, favorite outfits, favorite poses, nicknames, ongoing jokes) across sessions so she remembers what you liked yesterday.
3. **Multi-Character Group Banter & Turn-Taking Orchestrator:**
   * When multiple characters are on stage (or in Group Mode), a lightweight **Scene Director Router** chooses who speaks next based on:
     * Direct name/gaze targeting (who the camera is looking at or who the user addressed).
     * Inter-character reactions (e.g., if Diamond strips her coat and challenges Ruby, Ruby automatically gets a 1-sentence reactive chime-in 400 ms after Diamond finishes, while turning her head toward Diamond).
   * Maintain a strict **Audio Floor Lock** (unless an intentional quick laugh/reaction overlap is flagged) so TTS audio streams cleanly without garbled chatter, while non-speaking characters visibly **listen** (nodding, looking at the speaker, smiling, reacting with idle shifts).
4. **Interactive Instruction / Pacing State Machine ("Goon Mode" Loop):**
   * Maintain an explicit runtime state object shared between the LLM and Babylon.js:
     ```json
     {
       "mode": "goon_solo | goon_group | desk_standard",
       "heat": 0.65,
       "tempoBpm": 96,
       "activePhase": "tease | strip | instruct | countdown | cooldown",
       "countdown": { "active": true, "remainingSec": 10, "instruction": "Hands off while we set up." },
       "participants": ["diamond", "ruby"],
       "strippedLayers": { "diamond": ["cloth_layer_1_coat"], "ruby": [] },
       "activeProps": [{ "id": "neon_pole_1", "type": "neon_pole", "pos": [0, 0, 0] }]
     }
     ```
   * When a countdown reaches `0` (or the user speaks a reply / changes camera angle), the client posts an event back to the Director so the character seamlessly delivers the next spoken instruction, escalates clothing removal, or shifts choreography.

---

## 4. Synchronized Multi-Character Group Animations (`living/group-choreo.js`)

Making 2, 3, or 4 characters come together and perform synchronized dances, paired poses, or coordinated stripteases without drifting apart or clipping requires a dedicated **Group Choreography Engine**.

### Architecture: Shared `StageAnchor` + Master Clock + Paired Contact Solver

```text
[User Voice / LLM Directive: "All of you come together for a group dance & strip"]
                                     │
                                     ▼
                    ┌────────────────────────────────┐
                    │   living/group-choreo.js       │
                    │  (StageAnchor + Master Clock)  │
                    └────────────────────────────────┘
                      │              │              │
      ┌───────────────┘              │              └───────────────┐
      ▼                              ▼                              ▼
[Phase 1: GATHER]            [Phase 2: LOCKED SYNC]         [Phase 3: DISPERSE]
FootPlanner routes each      1 masterFrame drives all       Cross-fade 0.35s back
agent to slot.entryPos/Yaw   AnimationGroups simultaneously to solo/DeskRelays
+ optional spawned prop      + paired IK contact solver     + restore layers if exit
```

### Concrete Technical Mechanics for 6.3 Astra

1. **Group Choreography Manifest Schema (`group-manifest.json`, local):**
   ```json
   {
     "id": "quartet_burlesque_center_01",
     "label": "Center Stage Quartet",
     "minParticipants": 2,
     "maxParticipants": 4,
     "fps": 30,
     "durationFrames": 240,
     "loop": true,
     "propRequired": { "type": "neon_pole", "localPos": [0, 0, 0], "localYaw": 0 },
     "slots": [
       { "slotIndex": 0, "role": "lead",  "offsetPos": [0.0, 0,  0.45], "offsetYaw": 0.0,   "clip": "grp_burlesque_slot0.glb", "phaseOffsetFrames": 0 },
       { "slotIndex": 1, "role": "left",  "offsetPos": [-0.85, 0, -0.15], "offsetYaw": 0.35, "clip": "grp_burlesque_slot1.glb", "phaseOffsetFrames": 0 },
       { "slotIndex": 2, "role": "right", "offsetPos": [0.85, 0, -0.15], "offsetYaw": -0.35, "clip": "grp_burlesque_slot2.glb", "phaseOffsetFrames": 0 },
       { "slotIndex": 3, "role": "rear",  "offsetPos": [0.0, 0, -0.85], "offsetYaw": 0.0,   "clip": "grp_burlesque_slot3.glb", "phaseOffsetFrames": 0 }
     ],
     "contacts": [
       { "fromSlot": 1, "fromBone": "RightHand", "toSlot": 0, "toBone": "Hips", "offset": [-0.16, 0.04, 0.02], "startFrame": 60, "endFrame": 125, "blendFrames": 12 }
     ],
     "events": [
       { "frame": 45,  "type": "strip_layer", "slot": 0, "layer": "cloth_layer_1_coat" },
       { "frame": 90,  "type": "strip_layer", "slot": "all", "layer": "cloth_layer_2_top" },
       { "frame": 92,  "type": "camera_cut",  "preset": "groupOrbitLow" },
       { "frame": 120, "type": "director_cue", "cue": "react_to_strip" }
     ]
   }
   ```
2. **Gather & Align Without Teleporting:**
   * Spawn a `BABYLON.TransformNode("stageAnchor", scene)` at the requested stage center (or snap it to a spawned prop's `socket_root_snap`).
   * Assign participating operators to slots (`0..N-1`) by shortest Hungarian/greedy distance so they don't cross paths awkwardly.
   * Preempt `decideNextTask()` and `DeskRelays` (respecting active contact-lease finish if a handoff is mid-flight, or cancelling cleanly).
   * Route each operator with `FootPlanner` to her exact world-space slot target (`stageAnchor` × `slot.offsetPos`), rotate smoothly to `slot.offsetYaw`, and wait until all participants report `aligned === true` (within `0.04 m` and `0.08 rad`, with a `5.0s` safety timeout).
3. **Sub-Frame Master-Clock Synchronization (Zero Drift):**
   * Load each slot's animation-only `.glb` clip and retarget/bind its `TargetedAnimation`s onto the participant's live skeleton via `AnimationGroup.clone(name, targetConverter)`.
   * Call `group.normalize(0, durationFrames)` on every slot's `AnimationGroup`, start them paused (`speedRatio = 0`) with `enableBlending = true`, and step **one shared `masterFrame`** inside the render loop:
     ```javascript
     masterFrame = (masterFrame + dt * manifest.fps * speedScale) % manifest.durationFrames;
     for (const entry of activeSlots) {
       const f = (masterFrame + entry.slot.phaseOffsetFrames) % manifest.durationFrames;
       entry.animGroup.goToFrame(f);
     }
     ```
   * **Why this beats independent `start()` calls:** Even across frame drops, mobile thermal throttling, or variable 20/30/60 Hz render steps, all 4 characters remain locked to the exact same beat and spatial phase.
4. **Height-Difference & Paired Contact Correction:**
   * Paired animations authored on identical mannequins break when a tall character (`1.78 m`) interacts with a petite character (`1.62 m`).
   * During every active `contacts[]` window in `manifest.contacts`, compute the real world position of `toSlot`'s target bone + local offset, ramp blend weight with smoothstep over `blendFrames`, and run `living/pose.js`'s 2-bone arm IK solver on `fromSlot`'s arm so her palm actually rests on her partner's hip, shoulder, or prop socket—never floating in mid-air or stabbing through the torso.
5. **Group Animation Sourcing (How to Fill the Library Fast):**
   * **Unison / Formation Dances (Easiest):** Apply any single-character studio dance clip (XSTAGE, MocapDancer, BOOTH, MMD `.vmd`, FlowHMR) to 2–4 slots simultaneously with `phaseOffsetFrames: 0` (tight unison) or staggered `phaseOffsetFrames: 6–12` (wave/canon choreography).
   * **Paired / Multi-Character Interactive Scenes:** Export paired timelines from **Virt-A-Mate (VaM)** (multi-atom scenes recorded simultaneously to `atomA.bvh` + `atomB.bvh` from the exact same world origin), **MMD multi-dancer motion packs** (many BowlRoll/NicoNico routines ship with 2–5 synced `.vmd` files sharing world origin), **DAZ/Renderotica duo packs**, or **Koikatsu/HS2 Studio** multi-character timelines. Keep their shared world origin intact during Blender export so `offsetPos` is `[0,0,0]` or exact measured slot deltas.
6. **Dynamic Multi-Character Camera Framing (`living/camera-director.js`):**
   * When `groupChoreo.active` is true, compute the live bounding sphere of all participating operators' pelvises + heads:
     * `groupCenter` = weighted centroid (biased toward the currently speaking character or `role: "lead"`).
     * `groupRadius` = `Math.max(2.3, maxSpan * 1.45 * portraitAspectCompensation)` so all 2–4 characters stay framed cleanly on both desktop and iPhone `390×844`.
   * Support dedicated group presets:
     * **`groupShowcase`**: Slow front-to-3/4 wide sweep framing the whole squad.
     * **`groupOrbitLow`**: Low-angle floor-safe upward orbit around the formation (`beta: 1.74`).
     * **`groupSpeakerCut`**: Tight portrait zoom (`fov: 0.56`) onto whichever character is currently speaking or stripping, then glides back out to the full formation when the beat drops.

---

## 5. Natural-Language Director & Dynamic Prop Spawner Contracts

### A. WebSocket Protocol (`ws://localhost:8765/director`)
Keep the browser client (`living/goon-director.js`) completely decoupled from which local LLM/TTS backend the user runs. If the local server isn't running (e.g., on public GitHub Pages), the UI cleanly hides/disables live voice director controls and runs locally with zero console errors.

#### Client → Server Events
```json
{ "type": "user_utterance", "text": "All of you come center stage, spawn a pole, strip your coats and tease me", "focusedOperator": "diamond" }
{ "type": "scene_snapshot", "mode": "goon_group", "heat": 0.6, "operators": [...], "props": [...], "cameraZone": "low_rear" }
{ "type": "camera_gaze_event", "operator": "diamond", "zone": "low_rear", "dwellSeconds": 2.4 }
{ "type": "timer_event", "event": "countdown_complete", "instructionId": "inst_42" }
{ "type": "barge_in", "reason": "user_started_speaking" }
```

#### Server → Client Directives
```json
{
  "type": "director_packet",
  "id": "pkt_109",
  "speaker": "diamond",
  "speech": {
    "text": "Oh, you want all of us at once? Bold. Stay right where you are and watch closely.",
    "audioFormat": "pcm_s16le_24k | mp3_b64 | wav_b64",
    "audioChunk": "<base64>",
    "visemes": [{ "t": 0.00, "jawOpen": 0.12, "mouthSmile": 0.55 }],
    "mood": "sultry_dominant",
    "heatDelta": 0.15
  },
  "actions": [
    { "type": "prop_spawn", "id": "pole_main", "asset": "neon_pole", "pos": [0, 0, 0], "yaw": 0, "vfx": "hologram_materialize" },
    { "type": "group_choreo_start", "choreoId": "quartet_burlesque_center_01", "operators": ["diamond", "ruby", "emerald", "amethyst"], "anchorPropId": "pole_main" },
    { "type": "wardrobe_strip", "operator": "diamond", "layer": "cloth_layer_1_coat", "atSecond": 1.4, "tossImpulse": [0.35, 1.0, 0.7] },
    { "type": "camera_set", "preset": "groupOrbitLow", "focusOperator": "diamond", "eyeContact": true, "fov": 0.58 },
    { "type": "set_countdown", "seconds": 12, "caption": "Hands off · 12s" }
  ],
  "followupCue": { "nextSpeaker": "ruby", "delayMs": 450, "promptHint": "Playfully tease the user and hype up Diamond stripping her coat" }
}
```

### B. Dynamic Prop Spawner (`living/prop-spawner.js`)
* **Prop Manifest (`prop-manifest.json`, local):** Maps semantic prop IDs (`neon_pole`, `velvet_chair`, `lounge_couch`, `vanity_mirror`, `bar_stool`, `hologram_stage`) to local `.glb` URLs, bounding collision radius (used by camera occlusion raycast + `FootPlanner` avoidance), and named socket empties authored in Blender:
  * `socket_root_snap` (single-character prop anchor)
  * `socket_slot_0`, `socket_slot_1`, `socket_slot_2`, `socket_slot_3` (multi-character prop anchors)
  * `socket_hand_L`, `socket_hand_R`, `socket_hip` (optional IK contact magnets)
* **Hologram Materialize / Dematerialize VFX:** Scale-in over `0.45s` with a brief emissive cyan/magenta scanline sweep (`StandardMaterial` fresnel pulse) before revealing PBR materials—keeping spawned props stylistically native to the Oracle X deck.

### C. Clothing Removal Controller (Inside `living/goon-director.js`)
Support all three removal modes seamlessly based on what the loaded `.glb` exposes:
1. **Layered Submeshes (`cloth_layer_1_*`, `cloth_layer_2_*`, `cloth_layer_3_*`):** Disable skinned submesh at the animation's exact `AnimationEvent` frame, optionally clone/bake the garment pose and toss it with parabolic gravity onto `y = 0.02`, and track it for instant 1-click restoration.
2. **Morph-Target Peel (`morphTargetManager` names matching `*_Rip*` / `*_Peel*` / `*_Drop*`):** Tween morph influence `0 → 1` over `0.8s` + alpha-cutout dissolve.
3. **Preloaded Wardrobe Skin-Swap (`DeskWardrobe`):** Swap preloaded local stage `.glb` (`clothed` → `lingerie` → `nude`) behind a `120 ms` neon rim-flash while preserving `root.position`, `root.rotation.y`, and `masterFrame`.

### D. On-Demand AI Motion Generation Fallback (Local GPU Worker)
If the user asks for an action whose tags don't match anything in `clip-manifest.json`, the local Director server can:
1. Immediately play an in-character stalling idle + spoken line (*"Give me just a second to get into position..."*).
2. Call local **`Tencent HY-Motion 1.0` (`ComfyUI-HY-Motion1`)** or **`FlowHMR`** on the local GPU to generate a fresh skeletal clip → auto-retarget to the target rig in headless Blender (`blender --background --python retarget_clip.py`) → cache the resulting 300 KB animation-only `.glb` into the local manifest and stream its URL straight to `living/clip-player.js`.

---

## 6. Exact File-by-File Blueprint & Verification Plan for 6.3 Astra

To keep everything modular, testable, and safe alongside PR #10 (`work/3d-living-desk-integration`), implement in **isolated UMD modules under `living/`** (zero external npm dependencies in browser runtime; vanilla JS matching existing `living/*.js` style):

### Phase 1 — Core Fidelity & Secondary Motion (Highest Visual Impact)
| File | Responsibility | Key Exports & Integration Hook |
| :--- | :--- | :--- |
| `tools/prepare-rig.cjs` *(upgrade)* | Preserve native limb lengths & rest pose; expose `spine_01..05`, `clavicle_l/r`, `ball_l/r`, twist bones, facial bones; preserve `_M` alpha, OpenGL `_N` normals, `_ORM` maps. | Keep `LivingDesk.extended.1` backward compatible or add `LivingDesk.extended.2` accepted by `DeskWardrobe.extended()`. |
| `living/stride.js` + `index.html` *(upgrade)* | 3-phase ankle/toe roll (`src_ball_*`), knee pole bias in `poseLeg`, distributed `spine_01..05` + `clavicle_l/r` coupling, fix extra `</script>` typo on `index.html:164`. | Preserves `tests/stride.test.cjs` & `tests/desk-browser.cjs`. |
| `living/expression.js` *(upgrade)* | Auto-discover `src_*` hair, cloth, skirt, and soft-body chains on native rigs; run bounded damped angular springs driven by yaw rate, linear accel, and pelvis vertical accel. | Runs at 20/30/60 Hz; zero motion when `reduced === true`. |

### Phase 2 — Alive Presence, Lip-Sync & Full-Body Clip Engine
| File | Responsibility | Key Exports |
| :--- | :--- | :--- |
| `living/presence.js` *(new)* | 60 FPS micro-saccades, breathing tied to `heat`, half-lidded gaze, proximity awareness between operators, camera-zone dwell detector (`caught_looking` events). | `DeskPresence.create(agent, seed)` → `{ step(dt, ctx), setMood(mood, heat) }` |
| `living/lipsync.js` *(new)* | Model-neutral viseme smoother + `HeadAudio` AudioWorklet / WebSocket ARKit receiver + dual adapters (morph targets & UE5 facial bones). | `DeskLipSync.bind(agent)` → `{ attachAudioNode(node), pushFrame(frame), step(dt, reduced) }` |
| `living/clip-player.js` *(new)* | Loads lightweight animation-only `.glb` clips, clones/binds onto live rigs via `AnimationGroup`, manages smooth `0.3–0.45s` cross-fades, `AnimationGroupMask` upper/lower splits, and `AnimationEvent` callbacks. | `DeskClipPlayer.bind(agent)` → `{ play(clipUrl, opts), crossFadeTo(clipUrl, sec), stop(fadeSec), step(dt) }` |

### Phase 3 — Group Choreography, Props, Smart Camera & Goon Director
| File | Responsibility | Key Exports |
| :--- | :--- | :--- |
| `living/prop-spawner.js` *(new)* | Spawns/despawns local prop `.glb` assets with hologram materialize VFX, reads `socket_*` empties, exposes obstacle bounds for camera & navigation. | `DeskProps.create(scene)` → `{ spawn(spec), despawn(id), getSocket(id, name), obstacles() }` |
| `living/group-choreo.js` *(new)* | Shared `StageAnchor`, gather/align/lock/disperse state machine, single `masterFrame` sync across 2–4 `AnimationGroup`s, paired contact IK constraints via `living/pose.js`, timed `events[]` dispatcher. | `DeskGroupChoreo.create({ agents, props, pose, camera })` → `{ start(manifest, ids), update(dt), stop(fadeSec) }` |
| `living/camera-director.js` *(new)* | 6 solo glamour presets + 3 group framing presets (`groupShowcase`, `groupOrbitLow`, `groupSpeakerCut`), portrait FOV (`0.56–0.62`), floor-safe upward tilt (`upperBetaLimit = 1.88`), occlusion raycasting, semantic voice intent mapper, 9s touch override. | `CameraDirector.create({ camera, canvas, scene, props })` → `{ engage, setPreset, applyIntent, update }` |
| `living/goon-director.js` *(new)* | Optional `ws://localhost:8765/director` client, mic/text command bar, wardrobe strip/morph/skin-swap controller, countdown HUD pill, instant `Escape` / `Exit Goon Mode` full restore. | `DeskDirector.create(ctx)` → `{ connect(url), sendCommand(text), stripLayer, restoreAll, exit }` |

### Phase 4 — Local Private AI Server Companion (Kept Off Public Repo / Local Only)
Scaffold in a gitignored/private folder (`local-director/`):
* `server.py` (FastAPI + WebSocket `/director`)
* `brain.py` (Ollama / vLLM tool-calling LLM + Character Card V3 loader + Lorebook matcher + SQLite episodic memory + multi-character turn router)
* `voice.py` (Faster-Whisper STT + Silero VAD barge-in + Qwen3-TTS 1.7B / VoxCPM2 / Zonos + optional RVC v2 character voice converter)
* `lipsync_worker.py` (optional `dlp3d-ai/audio2face` ONNX frame generator when not using browser-side `HeadAudio`)
* `motion_fallback.py` (optional `HY-Motion 1.0` / `FlowHMR` + headless Blender retarget worker)

---

## 7. Automated Verification Checklist (Required Before Merging Any Runtime PR)

Every new browser module Astra adds should ship with dependency-free `node:test` suites (`tests/*.test.cjs`) and preserve full CI green status:
1. **Deterministic Unit Tests (`node --test`):**
   * `tests/presence.test.cjs`: Bounded eye/breath/head offsets at `20 / 30 / 60 Hz`, deterministic seeding, neutral output under `reducedMotion: true` and active `relay` contact.
   * `tests/group-choreo.test.cjs`: Slot assignment determinism, `masterFrame` lockstep sync across 2–4 agents at variable `dt` (zero inter-agent drift), contact-window weight ramp, timed strip/camera event dispatch, clean disperse & cancellation.
   * `tests/camera-director.test.cjs`: Floor-clearance math (`camY >= 0.18 m` across all pitches), portrait aspect radius scaling (`390×844` vs `1200×760`), touch-override pause window, semantic intent mapping, and group bounding-sphere framing.
   * `tests/goon-director.test.cjs`: Clothing-layer strip/restore idempotency, countdown timer transitions, graceful offline no-op when WebSocket server is absent, and strict rejection of external/untrusted asset origins.
2. **Browser Regression (`node tests/desk-browser.cjs`):**
   * Verify zero page errors on desktop (`1200×760`), portrait phone (`390×844`), and landscape phone (`844×390`).
   * Confirm existing `Team relay` (3.5 cm palm contact gate), `Wardrobe`, `Cinema`, and `Less motion` flows remain unbroken.
   * Confirm `Exit Goon Mode` / `Escape` restores all clothing layers, despawns temporary props, resets lighting, and hands agents cleanly back to the Living Desk scheduler.
