# Oracle X Living Desk — Animation Fidelity, Staging, Camera Angles & Goon Mode Guide

**Audience:** Engineering team, ChatGPT / Codex integration agents, and asset-pipeline contributors.  
**Repo Context Inspected:** `main` (`d5b79b4`) and PR #10 (`work/3d-living-desk-integration` up through `99dc9fc`).  
**Public Repo Safety Rule:** This guide documents engine architecture, retargeting math, and external asset sources only. **Never commit third-party copyrighted game models, paid mocap packs, or NSFW/explicit meshes or animations to this public repository or GitHub Pages.** Keep all custom/NSFW `.glb`, `.fbx`, `.vmd`, `.psa`, and texture bundles strictly local (loaded via the browser `Load GLB` picker, private host catalog, or local `IndexedDB`).

---

## Part 1: Why Imported Animations Currently Don't Look Like They Belong to the Model (Root-Cause Diagnosis for ChatGPT)

Inspecting `tools/prepare-rig.cjs`, `tools/prepare-idle.cjs`, `living/stride.js`, `living/idle.js`, `living/expression.js`, `living/pose.js`, and `index.html` on `work/3d-living-desk-integration` (`99dc9fc`) reveals **eight specific architectural bottlenecks** that make imported character rigs move like stiff proxy mannequins instead of natural, custom-authored characters.

### 1. Hard-Coded Cylinder Proportions & Baked A-Pose → I-Pose Distortion (`tools/prepare-rig.cjs`)
* **What happens now:** `normalize(g)` forces every imported skeleton onto one fixed synthetic rig (`Hips` at `y = 1.019`, `UpperArm` at `±0.165`, fixed limb lengths `.243 / .263 / .434 / .434`) and rotates every limb vector straight down to `(0, -1, 0)` while baking that warp directly into vertex positions (`tr[js[k]].point(v)`).
* **Why it looks wrong:**
  * Tall, petite, curvy, and armored characters all get squashed/stretched into the exact same proportions.
  * Rotating vertices out of the model's authored A-pose (~45° shoulder spread) straight into a vertical I-pose pinches armpits, deltoids, and hip creases before any animation plays.
* **Fix:**
  1. Preserve each character's **actual native bone lengths and shoulder/hip widths** (scaled uniformly by overall character height so the feet touch `y = 0`), instead of stretching limbs to hard-coded constants.
  2. Keep the native rest pose untouched in the vertex buffer and compute **rest-pose delta retargeting quaternions** (`q_target = q_rest_target * (q_map_inv * q_delta_source * q_map)`) at runtime or compile time rather than baking an I-pose deformation into the mesh.

### 2. Single-Bone Rigid Spine & Frozen Clavicles (`tools/prepare-rig.cjs` + `index.html`)
* **What happens now:**
  * All UE5 spine bones (`spine_01` through `spine_05`) are rigidly parented under one single driver node (`Spine`).
  * `clavicle_l` and `clavicle_r` are never driven at all—they stay locked in bind pose.
* **Why it looks wrong:**
  * Every torso twist, arch, hip sway, or lean bends at one sharp hinge in the lower back instead of a fluid S-curve.
  * Raising an arm, resting a hand on a hip, or swinging shoulders during a runway walk tears/pinches the shoulder joint because real human shoulder elevation comes ~30% from the clavicle and ~70% from the glenohumeral joint.
* **Fix:**
  * Distribute torso rotation across the actual spine chain (`spine_01`: 20%, `spine_02`: 25%, `spine_03`: 25%, `spine_04`/`spine_05`: 30%) and add neck blending (`neck_01` 45% + `head` 55%) for gaze and head tilts.
  * Drive `src_clavicle_l` / `src_clavicle_r` automatically at 25–35% of upper-arm pitch/elevation and roll so reaches, stretches, and dances keep clean shoulder silhouettes.

### 3. Missing Twist-Bone Distribution (`upperarm_twist`, `lowerarm_twist`, `thigh_twist`)
* **What happens now:** Only primary limb joints rotate; UE5 twist/roll helper bones (`upperarm_twist_01_l/r`, `lowerarm_twist_01_l/r`, `thigh_twist_01_l/r`) receive zero twist distribution.
* **Why it looks wrong:** Whenever a character rotates her wrist for a palm-up catch, hip-rest pose, or dance flourish, the forearm or upper arm pinches into a "candy-wrapper" collapse.
* **Fix:** Extract the twist component along the limb bone axis (`swing-twist decomposition`) and apply 50% of forearm axial twist to `src_lowerarm_twist_01_*` (and 40% of upper-arm axial twist to `src_upperarm_twist_01_*`).

### 4. Flat-Footed Procedural Stride & Missing Toe/Heel Roll (`index.html` + `living/stride.js`)
* **What happens now:**
  * `index.html` sets `boot = Q.RotationYawPitchRoll(leg.boot.rotation.y, 0, 0)`—locking every foot perfectly flat (`pitch = 0`, `roll = 0`) during the entire walk cycle.
  * `ball_l` / `ball_r` toe joints are completely frozen, and high-heel bind angles aren't compensated.
* **Why it looks wrong:** Even with CMU runway hip curves in `living/strides.js`, a character whose feet stay horizontally locked looks like she is skating or marching on stilts.
* **Fix:**
  * Add a **3-phase foot roll curve** driven by `gait.swing` progress (`t ∈ [0, 1]`):
    * **Push-off (lift):** Plantar-flex ankle (`+0.25 to +0.38 rad` pitch) + counter-bend `src_ball_*` (`-0.25 to -0.35 rad`) so toes peel smoothly off the floor.
    * **Mid-swing:** Slight toe drop (`+0.12 rad`) for feminine heel clearance.
    * **Heel-strike (landing):** Dorsi-flex ankle (`-0.16 rad`) easing to `0` on full weight transfer.
  * For high-heeled models, store a per-look `heelPitchOffset` and `soleHeightOffset` in the look calibration metadata so heels sit cleanly on `y = 0` without toes clipping through the plinth.

### 5. Planar Leg IK Without Knee Pole Bias (`index.html`)
* **What happens now:** `poseLeg` solves a 2D planar triangle from hip socket to ankle with no outward/forward knee pole control.
* **Why it looks wrong:** When `walkStyle === "strut"` narrows the foot track (`narrow > 0`), the thighs angle inward and knees can knock or clip into each other.
* **Fix:** Add an explicit forward-and-slightly-outward **knee pole target** in `poseLeg` (plus subtle external thigh roll on the stance leg) so cross-step runway walks keep knees aligned and thighs cleanly separated.

### 6. Over-Clamped Authored Idles (`tools/prepare-idle.cjs` + `living/idle.js`)
* **What happens now:**
  * `tools/prepare-idle.cjs` hard-clamps `Spine` to `0.10 rad` (~5.7°), `UpperArm` to `0.21 rad` (~12°), and `Forearm` to `0.18 rad` (~10°), strips all pelvis/hip/leg motion, and subtracts frame 0's rest pose.
  * `living/idle.js` resets immediately to `weight = 0` on any relay/reach with no blend-out.
* **Why it looks wrong:** Authentic lobby idles, stretches, and dance clips get flattened into barely perceptible micro-twitches, and they lose all hip weight-shift and stance attitude.
* **Fix:**
  * Support **full-body authored clips** (`clipMode: "upperAdditive" | "fullBody"`) where `fullBody` clips (dances, lounges, hero poses, Goon Mode sequences) temporarily take ownership of `Hips`, `Spine` chain, `Legs`, and `Arms` via Babylon's native `AnimationGroup` or full-skeleton quaternion tracks, while smoothly cross-fading (`0.25–0.40s` slerp) back to `FootPlanner` + `DeskPose` IK whenever a task or handoff starts.
  * Raise or remove the tiny angular caps on idle/emote tracks—only apply tight safety bounds during active `pickup` / `catch` / `dock` phases where the 3.5 cm palm-contact tolerance matters.

### 7. Zero Secondary Motion (Hair, Cloth, Soft-Body) on Native Imported Rigs (`living/expression.js`)
* **What happens now:** `living/expression.js` only runs spring physics on `j.HairFall` and `j.Hem`, which **only exist on the built-in synthetic mannequin**. On `native` (`src_pelvis`) imported rigs, `DeskExpression` only moves eyes and curls fingers—all hair chains, coat/skirt bones, straps, and soft-body bones stay 100% rigid.
* **Why it looks wrong:** Frozen hair and frozen soft-body geometry during a hip sway or turn immediately breaks visual believability.
* **Fix:** Auto-discover secondary bone chains on `native` rigs at load time by naming patterns (e.g., `hair`, `ponytail`, `bang`, `skirt`, `cape`, `cloth`, `ribbon`, `breast`/`chest`/`pec`, `glute`/`butt`) and run a lightweight per-frame **damped angular spring solver** driven by:
  * Parent root yaw velocity (`turn`) → lateral hair/skirt lag.
  * Horizontal acceleration (`accel`) → front/back hair/cloth trail.
  * Pelvis vertical acceleration (`d²y/dt²`) + step impact impulse → responsive bounce on soft-body and hair chains, strictly clamped to safe angles so meshes never invert.

### 8. Stripped UE5 Materials & Alpha Masks (`tools/prepare-rig.cjs`)
* **What happens now:** `tools/prepare-rig.cjs` converts diffuse textures to `removeAlpha()` 768px JPEGs, drops normal maps (`_N`), drops `ORM` (`_ORM`) / specular (`_S`) / opacity mask (`_M`) textures, and applies uniform `roughnessFactor: 0.76` with flat `emissiveFactor: 0.4`.
* **Why it looks wrong:**
  * Dropping alpha turns hair cards and eyelashes into opaque blocky shells.
  * Uniform chalky roughness flattens skin, latex, metallic armor, and glossy eyes into identical matte plastic.
* **Fix:**
  * Read the companion UE5 material JSONs (`MI_*.json`) when present during offline prep:
    * Preserve PNG/WebP alpha for `BLEND_Masked` / `BLEND_Translucent` materials (hair, eyelashes, eye cornea/highlights) with `alphaMode: "MASK"` (`alphaCutoff: 0.333`) or `"BLEND"`.
    * Flip DirectX normal map green channel (`255 - G`) into glTF OpenGL normal space and bind as `normalTexture`.
    * Wire `ORM` textures directly to glTF `occlusionTexture` (R) and `metallicRoughnessTexture` (G = roughness, B = metallic).
    * Drop the flat `0.4` self-emissive wash so directional key lighting and character-tracked rim lights sculpt real form and curves.

> **Minor Syntax Bug Spotted in `index.html` (`99dc9fc`):** Line 164 has a duplicate closing tag: `<script src="./living/idle.js"></script></script>`. Clean up the extra `</script>` on the next pass.

---

## Part 2: Recommended Animation Sources (Glamorous, Seductive & Explicit)

### A. Public-Safe / Web-Ready Sources (Suitable for Public Prototype & Baseline Locomotion)
| Source | Style / Vibe | Format | License / Cost | Best Use |
| :--- | :--- | :--- | :--- | :--- |
| **Adobe Mixamo** | Runway catwalks (`Catwalk Walk`, `Catwalk Walk Forward 03`, `Catwalk Twist`, `Catwalk Walk Turn 180`), hip dances (`Bellydancing`, `Booty Hip Hop Dance`, `Samba Dancing`, `Salsa Dancing`, `Rumba Dancing`), idles (`Female Standing Pose`), console touches (`Button Pushing`) | FBX (bake to GLB) | Free (royalty-free) | Baseline automated locomotion (`In Place` checked) and quick rally flourishes |
| **Cinevva Animation Library** | 260 motions + 99 static poses (standing, seated, dances, gestures) with live browser retargeting | **Direct GLB export** | Free (**CC0**) | Fast retargeting directly in browser without Blender |
| **Ready Player Me Animation Library** (GitHub) | Studio mocap split into **Feminine** & Masculine sets (Locomotion, Dance, Expression) | **GLB** & FBX | Free (check license for non-RPM meshes) | Clean feminine Babylon.js GLB prototypes |
| **Vinish Rigged Mannequins** | 36 seamless 30 FPS humanoid loops on a 65-bone Mixamo-named female rig | **GLB** | Free (**CC BY 4.0**) | Public-safe test rig + clips for `rig-lab/` |
| **ActorCore / Reallusion** (*Glamorous Moves – Female*, *Female Casual Moves*) | Supermodel runway walks, curved standing/sitting poses, relaxed lounge loops | FBX / GLB export | Paid (~$99/pack) | Polished hero station presence & transitions |

### B. High-Heat, Sultry, Striptease & Explicit Sources (Private / Local Builds Only)
| Source | Best Specific Packs / Creators | Formats | Pipeline to Babylon.js (`.glb`) |
| :--- | :--- | :--- | :--- |
| **XSTAGE** | *Sexy Dance 1*, *Sexy Dance 4*, *JuicySeyeon Sexy Dance 1* (30s tease/dance), *Sexy - Walking Two-Hands Hairflip* (4s loop) | **GLB**, FBX, BVH, MMD | Fastest: retarget in XSTAGE Motion Studio and export directly to `.glb` |
| **MocapDancer** (ArtStation / Sketchfab) | *Pole 1* (29.5s acrobatic pole dance loop, 60 fps), *The Real Twerk* & *The Real Twerk 2* (106–190 bpm), *Booka Shake*, *Sexy and I Know It* | FBX (UE/Unity) | Clean 60 fps seamless loops; retarget in Blender (Auto-Rig Pro / Rokoko) → `.glb` |
| **BOOTH** | VRChat/VRM creator packs: seductive hip-sway walks, alluring standing/sitting idles, chest/hip pop loops, burlesque & club dances, teasing stretches (search `sexy dance`, `burlesque`, `heels`, `セクシー ダンス`) | `.fbx`, `.unitypackage`, `.vmd` | Retarget in Blender; trim into 4–8s interruptible loops |
| **Virt-A-Mate (VaM) Hub** | **VamTimbo** (*Undone* striptease, *Mirror Dance*), **KittyMocap** (*Temptation in the Office*, *Lady in Red*, *Teasing in front of the mirror*, solo/duo erotic mocaps), **CuddleMocap** (*Date Night*, *Witch's Seduction*) | `.var` (timeline / BVH) | Export `.bvh` in VaM Creator mode → retarget onto target skeleton in Blender → `.glb` |
| **Renderotica** | *Director's Cut Lap Dance*, *MMS Animation Solo*, *Victoria POV*, plus **EZ ACCESS** & undressing clothing morph/pose packs | DAZ Studio (Genesis 8 / 8.1 / 9) | Best source for **actual clothing-removal sequences & morph targets**; bridge to Blender via Diffeomorphic → `.glb` |
| **MMD Motion Archives** (BowlRoll / NicoNico / DeviantArt) | Sensual K-pop, burlesque, hip-roll, body-wave, twerk, heels routines (*Buttons*, *Partition*, *Gimme×Gimme*, *WAVE*, *MeMeMe*) | `.vmd` | Import via Blender **`mmd_tools`**, strip root drift, slice clean loops → `.glb` |
| **SmutBase** & **Koikatsu (KKBP)** | Modular anatomically complete Blender rigs with removable outfit layers + large anime teasing/stripping/explicit clip pool | `.blend`, KKBP → Blender | Ideal base rigs for layered outfit stripping in Goon Mode |
| **Truebones** (Gumroad) | *Free Red-Light (Sexy Dance) Stripper Moves* + paid adult mocap bundles | FBX, BVH | Free starter pole/stripper clips (requires joint cleanup in Blender) |
| **Private Drive Archive (Existing Assets)** | Invisible Woman `HoverIdle.psa` / `CardPose.psa`; Emma Frost `Emote_1053001201.psa` / `Emote_10535002020.psa` (`_Lobby` variants) | `.psa` (ActorX) | Retarget in Blender or expanded `prepare-idle.cjs` without harsh angle clamping |

### C. Retargeting Checklist So Imported Clips Belong to the Model
1. **Always export locomotion `In Place`:** Remove horizontal XZ root translation from walks/turns so `FootPlanner` and `agent.root.position` own movement without rubber-banding.
2. **Preserve pelvic height & lateral hip sway:** Strip *only* forward travel—keep pelvis vertical bounce (`Y`), lateral weight shift (`X`), pelvic tilt, and pelvic roll intact.
3. **Retarget in T-pose or matched A-pose with `Auto-Rig Pro` / `Rokoko` / `Mixamo`:** Never copy raw local Euler angles between mismatched skeletons (`UE5` Z-up vs `Mixamo` Y-up vs `MMD`). Always map via world-space rest-pose delta conversion.
4. **Bake at 30 FPS with quaternion compression:** Keeps mobile `.glb` clip payloads small while preserving smooth slerp interpolation in Babylon.js.
5. **Define interrupt windows in clip metadata:** Tag every sexy idle, dance, or strip clip with `{ loop, interruptible, allowLowerBodyOverride, allowUpperBodyIK }` so automated market/risk relays can smoothly blend out without snapping.

---

## Part 3: Character-Relative Suggestive & Glamour Camera Director

Instead of static world cameras, anchor every shot to the active operator's live facing direction (`frontAlpha = Math.PI / 2 - agent.root.rotation.y`) with portrait focal compression, floor-safe upward angles, and instant user touch override.

### Camera Presets
| Preset | Framing & Vibe | Target Height (`y`) | Pitch (`beta`) | Distance (`radius`) | FOV | Automated Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Catwalk Trail** | Low rear 3/4 follow showing hip sway and heels while walking | `0.98 m` | `1.56 rad` | `1.88 m` | `0.62` | `navigate` / `depart` |
| **Low Power** | Floor-level upward tilt emphasizing legs, waist, and silhouette | `1.08 m` | `1.78 rad` (upward) | `2.05 m` | `0.58` | Station arrival, stretch idle, strip stage |
| **High Tease** | Flattering portrait angle looking slightly down while she looks up at the lens | `1.34 m` | `1.16 rad` (downward) | `1.38 m` | `0.56` | Close inspection, alert reaction, tap-to-focus |
| **Reveal Pan** | Slow 3.8s smoothstep glide from heels/hips up to bust and eyes | `0.62 → 1.44 m` | `1.70 → 1.46 rad` | `1.62 → 1.24 m` | `0.56` | Momentum rally / Showcase / Goon Mode |
| **Curve Orbit** | Slow sinusoidal front → side → 3/4 back arc | `1.06 m` | `1.58 rad` | `1.95 m` | `0.60` | Idle poses, lounge animations, dance loops |
| **Side Profile** | 90° flank framing that avoids console occlusion and highlights posture/arch | `1.10 m` | `1.52 rad` | `1.76 m` | `0.60` | `reach` / `inspect` at holographic terminals |

### Essential Camera Polish Features
* **Portrait Lens Compression (`fov: 0.56–0.62 rad`):** Tightens Babylon's wide `0.8 rad` default FOV during glamour shots to eliminate close-up limb distortion.
* **Floor-Safe Upward Tilt:** Raise `camera.upperBetaLimit = 1.88` while clamping world camera height `>= 0.18 m` via `safeMaxBeta = Math.acos(clamp((0.18 - targetY) / radius, -0.95, 0.95))`.
* **Camera-Aware Eye Contact ("Caught Looking"):** When `Catwalk Trail` or `High Tease` is active and no relay contact is locked, smoothly blend head + eye tracking toward `camera.position` (slow `4–5 * dt` ease with subtle `±0.12 rad` head tilt).
* **Character-Tracked Rim Light:** Offset a dedicated rim light opposite `camera.alpha` in Cinema/Goon mode to outline curves, hair edges, and fabric sheen against the dark deck.
* **Touch Override & Mobile Portrait Framing:** Pause auto-director for 9s on `pointerdown` so user orbiting never fights the camera; scale `radius` on narrow portrait screens (`aspect < 0.75`) so full-body shots stay inside the viewport.
* **HUD Dim / Cinema Bar:** Collapse bottom cards cleanly (building on the existing `.cinematic` class in `living/desk.css`) so iPhone viewports don't block the character's lower body.

---

## Part 4: "Goon Mode" & Clothing Removal ("Rip Clothes Off") Architecture

### Critical Asset Constraint
Standard game-ripped character meshes (including the Marvel Rivals models) are **single-shell clothed meshes with no anatomy underneath**. Hiding the suit mesh deletes the torso. Real clothing removal requires **modular layered meshes**, **morph-target garments**, or **multi-stage skin swaps**.

### Three Supported Outfit-Removal Mechanisms

#### Method 1: Layered Skinned Submesh Stripping (Most Realistic)
* **Asset setup:** Use modular rigs (SmutBase / DAZ Genesis 8–9 / custom Blender) with a complete base body mesh and separate skinned clothing submeshes sharing the same skeleton, tagged by layer name:
  * `cloth_layer_1_*` (coat, jacket, cloak, armor plates)
  * `cloth_layer_2_*` (top, bodysuit, skirt, pants)
  * `cloth_layer_3_*` (lingerie / undergarments)
* **Runtime rip sequence:**
  1. Trigger a grab/pull animation clip (or procedural two-hand reach to collar/waist).
  2. At the configured timestamp marker (e.g., `t = 1.4s`), set `submesh.setEnabled(false)` on the skinned garment.
  3. Spawn a lightweight baked-pose clone (`mesh.bakeCurrentTransformIntoVertices()` or static proxy) that receives an outward velocity + spin impulse and drops onto the deck floor (`y = 0.02`), accompanied by a brief neon particle burst.

#### Method 2: Morph-Target Peel + Dissolve Rip (Zero Physics Overhead)
* **Asset setup:** Export garments with glTF Morph Targets (`Top_RipOpen`, `Skirt_Drop`, `Suit_Peel`) from DAZ *EZ ACCESS* or Blender Shape Keys.
* **Runtime sequence:** Drive `morphTarget.influence` `0 → 1` synchronized to the character's arm pull, then run an alpha-cutout dissolve threshold with a glowing magenta/cyan rim edge as the garment clears the body.

#### Method 3: Preloaded Skin-Swap Striptease (Works Immediately with `living/wardrobe.js`)
* **Asset setup:** Supply 2–3 preloaded local `.glb` variants per look in the private catalog (`clothed.glb` → `lingerie.glb` → `nude.glb`).
* **Runtime sequence:** During a 120 ms flash burst, spin move, or camera cut (mid-`Reveal Pan`), hot-swap the active `AssetContainer` in place while preserving `agent.root.position`, `agent.root.rotation.y`, and the current dance animation clock.

### Goon Mode State Machine & Integration Plan
When **Goon Mode** is toggled on (or triggered via a simulated mega-rally showcase event):
1. **Preempt Desk Patrols:** Pause `decideNextTask()` and defer non-urgent `DeskRelays` transfers (keeping the read-only simulation banner and instant exit/reset button active).
2. **Center-Stage Formation:** Route all 4 operators to staggered stage marks around the central plinth facing the camera.
3. **Staged Choreography Timeline:**
   * **Stage 1 (0–4s — Strut & Tease):** Runway walk to center mark (`Catwalk Trail` camera + over-the-shoulder glance).
   * **Stage 2 (4–9s — Strip Layer 1):** Trigger rip/strip sequence on `cloth_layer_1_*` (or swap to stage-2 `.glb`), shift deck rim lighting to deep magenta/crimson, cut to `Low Power` camera.
   * **Stage 3 (9–15s+ — Strip Layer 2 & Showcase Loops):** Strip `cloth_layer_2_*` / `cloth_layer_3_*` into full-body twerk / pole / burlesque / explicit loops while cycling `Reveal Pan` → `Curve Orbit` → `High Tease` with soft-body spring-bone bounce active.
4. **Clean Exit / Instant Restore:** Pressing **Exit Goon Mode** (or `Escape` / enabling **Less motion**) immediately restores all `cloth_layer_*` submeshes (or restores each operator's clothed `.glb`), resets deck lighting to cyan/gold, and hands operators smoothly back to the Living Desk scheduler.

---

## Part 5: Prioritized Implementation Checklist for ChatGPT / Next PR

To make existing models look like their animations truly belong to them first—before layering Goon Mode and glamour cameras—execute in this order:

1. **Fix `tools/prepare-rig.cjs`:**
   * Stop overwriting limb lengths and stop baking an I-pose warp into vertices; preserve native rest proportions + native `spine_01..05`, `clavicle_l/r`, `ball_l/r`, and twist bones.
   * Preserve alpha masks (`_M`), OpenGL-flipped normal maps (`_N`), and `ORM` roughness/metallic maps from `MI_*.json`.
2. **Upgrade `living/stride.js` + `index.html`:**
   * Add 3-phase foot roll (`ankle pitch` + `ball` toe bend) and knee pole bias in `poseLeg`.
   * Distribute spine twist/roll across `spine_01..05` and couple `clavicle_l/r` to arm elevation.
   * Fix the extra `</script>` typo on `index.html` line 164.
3. **Upgrade `living/expression.js`:**
   * Add auto-discovered damped spring chains for `src_*` hair, cloth, and soft-body bones on `native` imported rigs.
4. **Add Full-Body Clip Playback (`living/clip-player.js` or expanded `living/idle.js`):**
   * Support full-body `.glb` `AnimationGroup` playback with smooth slerp cross-fades to/from procedural gait & palm-contact IK so XSTAGE / MocapDancer / BOOTH / VaM / MMD clips play at full range without clamping.
5. **Add `living/camera-director.js` + `living/goon-mode.js`:**
   * Wire the 6 character-relative glamour camera presets, Cinema HUD toggle, layered clothing-strip controller (`cloth_layer_*` / morph / skin-swap), and instant restore.
