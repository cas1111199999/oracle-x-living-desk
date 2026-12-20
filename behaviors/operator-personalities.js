(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.OperatorPersonalities = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const LIMITS = Object.freeze({
    headRad: 0.3,
    armRad: 0.45,
    breathMeters: 0.004
  });

  const STATES = Object.freeze(["idle", "navigate", "orient", "reach", "depart"]);
  const EVENTS = Object.freeze(["momentum", "risk", "docked"]);

  const WALK_EASE_OUT_DURATION = 0.3;
  const RESUME_BLEND_DURATION = 0.25;
  const MAX_DT_SECONDS = 60;
  const EPSILON = 1e-6;

  function clamp(value, min, max) {
    if (typeof value !== "number" || !Number.isFinite(value)) return 0;
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function cleanZero(value) {
    return Math.abs(value) < 1e-12 ? 0 : value;
  }

  function clampOutputs(raw, gesture) {
    return {
      lookYaw: cleanZero(clamp(raw.lookYaw, -LIMITS.headRad, LIMITS.headRad)),
      lookPitch: cleanZero(clamp(raw.lookPitch, -LIMITS.headRad, LIMITS.headRad)),
      leftArmPitch: cleanZero(clamp(raw.leftArmPitch, -LIMITS.armRad, LIMITS.armRad)),
      leftElbowPitch: cleanZero(clamp(raw.leftElbowPitch, -LIMITS.armRad, LIMITS.armRad)),
      breathOffset: cleanZero(clamp(raw.breathOffset, -LIMITS.breathMeters, LIMITS.breathMeters)),
      gesture: String(gesture || "neutral")
    };
  }

  function neutralOutput() {
    return {
      lookYaw: 0,
      lookPitch: 0,
      leftArmPitch: 0,
      leftElbowPitch: 0,
      breathOffset: 0,
      gesture: "neutral"
    };
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function attackHoldRelease(u, attackFrac, releaseFrac) {
    if (u <= 0 || u >= 1) return 0;
    const a = attackFrac > 0 ? smoothstep(0, attackFrac, u) : 1;
    const r = releaseFrac > 0 ? 1 - smoothstep(1 - releaseFrac, 1, u) : 1;
    return a * r;
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function createRng(profileId, seed) {
    const seedKey = seed === undefined || seed === null ? "default" : String(seed);
    let state = hashString(`${profileId}::${seedKey}`);
    return function nextFloat() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function range(rng, min, max) {
    return min + rng() * (max - min);
  }

  function evaluateWave(kind, u) {
    switch (kind) {
      case "sweep":
        return Math.sin(2 * Math.PI * u);
      case "double":
        return Math.sin(Math.PI * u) * (0.65 + 0.35 * Math.cos(2 * Math.PI * u));
      case "nod2":
        return Math.pow(Math.sin(2 * Math.PI * u), 2);
      case "hold":
      default:
        return 1;
    }
  }

  const PROFILES = Object.freeze({
    diamond: Object.freeze({
      id: "diamond",
      idleFadeInRate: 5.5,
      initialDelay: [0.18, 0.42],
      breathHz: 0.24,
      breathAmp: 0.0024,
      ambientYaw: 0.07,
      ambientYawFreq: 0.55,
      ambientPitch: 0.018,
      ambientPitchFreq: 0.35,
      idleGestures: [
        {
          name: "scan-room",
          duration: [2.1, 2.8],
          gap: [0.65, 1.3],
          attack: 0.22,
          release: 0.24,
          yaw: 0.21,
          yawWave: "sweep",
          pitch: -0.025,
          pitchWave: "hold",
          arm: -0.04,
          elbow: -0.09,
          armWave: "hold"
        },
        {
          name: "horizon-glance",
          duration: [1.7, 2.3],
          gap: [0.7, 1.4],
          attack: 0.24,
          release: 0.26,
          yaw: 0.19,
          yawWave: "hold",
          pitch: 0.02,
          pitchWave: "hold",
          arm: -0.06,
          elbow: -0.08,
          armWave: "hold"
        },
        {
          name: "steady-check",
          duration: [1.6, 2.2],
          gap: [0.75, 1.45],
          attack: 0.25,
          release: 0.25,
          yaw: 0.13,
          yawWave: "hold",
          pitch: 0.085,
          pitchWave: "hold",
          arm: -0.05,
          elbow: -0.11,
          armWave: "hold"
        },
        {
          name: "composed-shift",
          duration: [1.8, 2.5],
          gap: [0.8, 1.5],
          attack: 0.28,
          release: 0.28,
          yaw: 0.09,
          yawWave: "sweep",
          pitch: -0.02,
          pitchWave: "hold",
          arm: -0.09,
          elbow: -0.13,
          armWave: "hold"
        }
      ],
      reactions: {
        risk: {
          name: "risk-assess",
          duration: 1.15,
          attack: 0.18,
          release: 0.32,
          lookYaw: -0.22,
          yawWave: "hold",
          lookPitch: 0.08,
          pitchWave: "hold",
          leftArmPitch: -0.14,
          leftElbowPitch: -0.22,
          armWave: "hold",
          breathOffset: 0.0012
        },
        momentum: {
          name: "momentum-track",
          duration: 1.05,
          attack: 0.18,
          release: 0.3,
          lookYaw: 0.2,
          yawWave: "hold",
          lookPitch: -0.07,
          pitchWave: "hold",
          leftArmPitch: -0.16,
          leftElbowPitch: -0.18,
          armWave: "hold",
          breathOffset: 0.0018
        },
        docked: {
          name: "docked-ack",
          duration: 0.95,
          attack: 0.2,
          release: 0.3,
          lookYaw: 0.05,
          yawWave: "hold",
          lookPitch: 0.14,
          pitchWave: "nod2",
          leftArmPitch: -0.08,
          leftElbowPitch: -0.14,
          armWave: "hold",
          breathOffset: 0.0008
        }
      }
    }),

    ruby: Object.freeze({
      id: "ruby",
      idleFadeInRate: 7.5,
      initialDelay: [0.1, 0.26],
      breathHz: 0.34,
      breathAmp: 0.0032,
      ambientYaw: 0.045,
      ambientYawFreq: 1.15,
      ambientPitch: 0.024,
      ambientPitchFreq: 0.95,
      idleGestures: [
        {
          name: "quick-glance",
          duration: [0.95, 1.35],
          gap: [0.35, 0.75],
          attack: 0.2,
          release: 0.24,
          yaw: 0.23,
          yawWave: "hold",
          pitch: -0.05,
          pitchWave: "hold",
          arm: -0.11,
          elbow: -0.17,
          armWave: "hold"
        },
        {
          name: "energetic-nod",
          duration: [1.0, 1.45],
          gap: [0.4, 0.85],
          attack: 0.18,
          release: 0.24,
          yaw: 0.09,
          yawWave: "hold",
          pitch: 0.13,
          pitchWave: "nod2",
          arm: -0.15,
          elbow: -0.23,
          armWave: "hold"
        },
        {
          name: "ready-bounce",
          duration: [1.05, 1.55],
          gap: [0.35, 0.8],
          attack: 0.22,
          release: 0.25,
          yaw: 0.12,
          yawWave: "sweep",
          pitch: -0.04,
          pitchWave: "hold",
          arm: -0.2,
          elbow: -0.28,
          armWave: "double"
        },
        {
          name: "snap-check",
          duration: [0.9, 1.3],
          gap: [0.4, 0.85],
          attack: 0.18,
          release: 0.24,
          yaw: 0.2,
          yawWave: "sweep",
          pitch: -0.075,
          pitchWave: "hold",
          arm: -0.12,
          elbow: -0.19,
          armWave: "hold"
        }
      ],
      reactions: {
        momentum: {
          name: "momentum-surge",
          duration: 0.9,
          attack: 0.16,
          release: 0.28,
          lookYaw: 0.18,
          yawWave: "hold",
          lookPitch: -0.11,
          pitchWave: "double",
          leftArmPitch: -0.34,
          leftElbowPitch: -0.38,
          armWave: "double",
          breathOffset: 0.0028
        },
        risk: {
          name: "risk-snap",
          duration: 0.85,
          attack: 0.15,
          release: 0.28,
          lookYaw: -0.25,
          yawWave: "sweep",
          lookPitch: 0.09,
          pitchWave: "hold",
          leftArmPitch: -0.24,
          leftElbowPitch: -0.32,
          armWave: "hold",
          breathOffset: 0.002
        },
        docked: {
          name: "docked-snap",
          duration: 0.75,
          attack: 0.16,
          release: 0.26,
          lookYaw: 0.06,
          yawWave: "hold",
          lookPitch: 0.16,
          pitchWave: "nod2",
          leftArmPitch: -0.16,
          leftElbowPitch: -0.26,
          armWave: "hold",
          breathOffset: 0.0018
        }
      }
    }),

    emerald: Object.freeze({
      id: "emerald",
      idleFadeInRate: 4.5,
      initialDelay: [0.26, 0.55],
      breathHz: 0.19,
      breathAmp: 0.002,
      ambientYaw: 0.028,
      ambientYawFreq: 0.32,
      ambientPitch: 0.014,
      ambientPitchFreq: 0.25,
      idleGestures: [
        {
          name: "cautious-check",
          duration: [2.2, 3.0],
          gap: [1.05, 1.9],
          attack: 0.28,
          release: 0.3,
          yaw: 0.1,
          yawWave: "sweep",
          pitch: 0.06,
          pitchWave: "hold",
          arm: -0.05,
          elbow: -0.09,
          armWave: "hold"
        },
        {
          name: "steady-watch",
          duration: [2.0, 2.8],
          gap: [1.1, 2.0],
          attack: 0.3,
          release: 0.3,
          yaw: 0.09,
          yawWave: "hold",
          pitch: 0.08,
          pitchWave: "hold",
          arm: -0.04,
          elbow: -0.07,
          armWave: "hold"
        },
        {
          name: "deliberate-glance",
          duration: [2.1, 2.9],
          gap: [1.15, 2.0],
          attack: 0.28,
          release: 0.3,
          yaw: 0.11,
          yawWave: "hold",
          pitch: 0.03,
          pitchWave: "hold",
          arm: -0.05,
          elbow: -0.08,
          armWave: "hold"
        },
        {
          name: "measured-settle",
          duration: [2.3, 3.1],
          gap: [1.2, 2.1],
          attack: 0.3,
          release: 0.32,
          yaw: 0.06,
          yawWave: "hold",
          pitch: 0.045,
          pitchWave: "hold",
          arm: -0.07,
          elbow: -0.1,
          armWave: "hold"
        }
      ],
      reactions: {
        risk: {
          name: "risk-guard",
          duration: 1.35,
          attack: 0.22,
          release: 0.34,
          lookYaw: -0.18,
          yawWave: "hold",
          lookPitch: 0.12,
          pitchWave: "hold",
          leftArmPitch: -0.28,
          leftElbowPitch: -0.34,
          armWave: "hold",
          breathOffset: -0.0014
        },
        momentum: {
          name: "momentum-verify",
          duration: 1.2,
          attack: 0.24,
          release: 0.32,
          lookYaw: 0.14,
          yawWave: "hold",
          lookPitch: 0.06,
          pitchWave: "hold",
          leftArmPitch: -0.1,
          leftElbowPitch: -0.16,
          armWave: "hold",
          breathOffset: 0.0006
        },
        docked: {
          name: "docked-confirm",
          duration: 1.1,
          attack: 0.25,
          release: 0.35,
          lookYaw: 0.03,
          yawWave: "hold",
          lookPitch: 0.15,
          pitchWave: "hold",
          leftArmPitch: -0.08,
          leftElbowPitch: -0.16,
          armWave: "hold",
          breathOffset: 0.0005
        }
      }
    }),

    amethyst: Object.freeze({
      id: "amethyst",
      idleFadeInRate: 6.0,
      initialDelay: [0.16, 0.38],
      breathHz: 0.26,
      breathAmp: 0.0026,
      ambientYaw: 0.055,
      ambientYawFreq: 0.68,
      ambientPitch: -0.032,
      ambientPitchFreq: 0.52,
      idleGestures: [
        {
          name: "curious-peek",
          duration: [1.5, 2.2],
          gap: [0.6, 1.2],
          attack: 0.24,
          release: 0.26,
          yaw: 0.19,
          yawWave: "hold",
          pitch: -0.13,
          pitchWave: "hold",
          arm: -0.1,
          elbow: -0.18,
          armWave: "hold"
        },
        {
          name: "ponder-study",
          duration: [1.8, 2.5],
          gap: [0.65, 1.3],
          attack: 0.24,
          release: 0.28,
          yaw: 0.15,
          yawWave: "hold",
          pitch: -0.11,
          pitchWave: "hold",
          arm: -0.18,
          elbow: -0.28,
          armWave: "hold"
        },
        {
          name: "inquisitive-nod",
          duration: [1.5, 2.1],
          gap: [0.55, 1.15],
          attack: 0.22,
          release: 0.26,
          yaw: 0.17,
          yawWave: "sweep",
          pitch: -0.1,
          pitchWave: "double",
          arm: -0.11,
          elbow: -0.19,
          armWave: "hold"
        },
        {
          name: "inspect-high",
          duration: [1.6, 2.3],
          gap: [0.65, 1.25],
          attack: 0.25,
          release: 0.27,
          yaw: 0.13,
          yawWave: "hold",
          pitch: -0.16,
          pitchWave: "hold",
          arm: -0.09,
          elbow: -0.15,
          armWave: "hold"
        }
      ],
      reactions: {
        momentum: {
          name: "momentum-intrigue",
          duration: 1.1,
          attack: 0.2,
          release: 0.3,
          lookYaw: 0.22,
          yawWave: "hold",
          lookPitch: -0.16,
          pitchWave: "hold",
          leftArmPitch: -0.22,
          leftElbowPitch: -0.3,
          armWave: "hold",
          breathOffset: 0.0018
        },
        risk: {
          name: "risk-analyze",
          duration: 1.2,
          attack: 0.2,
          release: 0.32,
          lookYaw: -0.2,
          yawWave: "sweep",
          lookPitch: -0.1,
          pitchWave: "double",
          leftArmPitch: -0.2,
          leftElbowPitch: -0.28,
          armWave: "hold",
          breathOffset: 0.001
        },
        docked: {
          name: "docked-note",
          duration: 1.0,
          attack: 0.2,
          release: 0.3,
          lookYaw: 0.09,
          yawWave: "hold",
          lookPitch: 0.12,
          pitchWave: "nod2",
          leftArmPitch: -0.14,
          leftElbowPitch: -0.22,
          armWave: "hold",
          breathOffset: 0.0012
        }
      }
    })
  });

  function resolveProfile(id) {
    const key = String(id || "").trim().toLowerCase();
    return PROFILES[key] || PROFILES.diamond;
  }

  function normalizeState(rawState) {
    if (typeof rawState !== "string") return "idle";
    const key = rawState.trim().toLowerCase();
    return STATES.indexOf(key) !== -1 ? key : "idle";
  }

  function normalizeEvent(rawEvent) {
    if (typeof rawEvent !== "string") return null;
    const key = rawEvent.trim().toLowerCase();
    return EVENTS.indexOf(key) !== -1 ? key : null;
  }

  function isNeutralState(state, reducedMotion) {
    return Boolean(reducedMotion) || state === "reach" || state === "orient";
  }

  function isWalkingState(state) {
    return state === "navigate" || state === "depart";
  }

  function hasNonZeroOffsets(pose) {
    if (!pose) return false;
    return (
      Math.abs(pose.lookYaw) > EPSILON ||
      Math.abs(pose.lookPitch) > EPSILON ||
      Math.abs(pose.leftArmPitch) > EPSILON ||
      Math.abs(pose.leftElbowPitch) > EPSILON ||
      Math.abs(pose.breathOffset) > EPSILON
    );
  }

  function spawnIdleGesture(profile, rng, startTime, gestureIndex) {
    const templates = profile.idleGestures;
    // Show the operator's signature gesture first, then vary deterministically.
    const template =
      gestureIndex === 0
        ? templates[0]
        : templates[Math.floor(rng() * templates.length)];
    const dir = rng() < 0.5 ? -1 : 1;
    const ampScale = range(rng, 0.82, 1.08);
    const duration = range(rng, template.duration[0], template.duration[1]);
    const gapAfter = range(rng, template.gap[0], template.gap[1]);

    return {
      name: template.name,
      startTime,
      duration,
      endTime: startTime + duration,
      gapAfter,
      attack: template.attack,
      release: template.release,
      yaw: template.yaw * dir * ampScale,
      yawWave: template.yawWave,
      pitch: template.pitch * ampScale,
      pitchWave: template.pitchWave,
      arm: template.arm * ampScale,
      elbow: template.elbow * ampScale,
      armWave: template.armWave
    };
  }

  function create(id, seed) {
    const normalizedId = String(id || "diamond").trim().toLowerCase() || "diamond";
    const profile = resolveProfile(normalizedId);
    const rng = createRng(normalizedId, seed);

    const phaseYaw = rng() * Math.PI * 2;
    const phasePitch = rng() * Math.PI * 2;
    const phaseBreath = rng() * Math.PI * 2;

    let idleClock = 0;
    let idleWeight = 0;
    let gestureCounter = 0;
    let nextGestureAt = range(rng, profile.initialDelay[0], profile.initialDelay[1]);
    let activeIdle = null;
    let activeReaction = null;

    let prevMode = "neutral";
    let walkStartPose = null;
    let walkEaseElapsed = 0;
    let resumeStartPose = null;
    let resumeElapsed = 0;
    let lastOutput = neutralOutput();

    function resetToNeutral() {
      idleWeight = 0;
      activeReaction = null;
      walkStartPose = null;
      walkEaseElapsed = 0;
      resumeStartPose = null;
      resumeElapsed = 0;
      prevMode = "neutral";
      lastOutput = neutralOutput();
      return neutralOutput();
    }

    function update(dt, context) {
      const safeDt =
        typeof dt === "number" && Number.isFinite(dt) && dt > 0
          ? Math.min(dt, MAX_DT_SECONDS)
          : 0;
      const ctx = context && typeof context === "object" ? context : {};
      const state = normalizeState(ctx.state);
      const event = normalizeEvent(ctx.event);
      const reducedMotion = Boolean(ctx.reducedMotion);

      if (isNeutralState(state, reducedMotion)) {
        return resetToNeutral();
      }

      if (isWalkingState(state)) {
        if (prevMode !== "walk") {
          walkStartPose = hasNonZeroOffsets(lastOutput) ? { ...lastOutput } : null;
          walkEaseElapsed = 0;
          idleWeight = 0;
          activeReaction = null;
          resumeStartPose = null;
          resumeElapsed = 0;
          prevMode = "walk";
        }

        walkEaseElapsed += safeDt;
        const fade = 1 - smoothstep(0, WALK_EASE_OUT_DURATION, walkEaseElapsed);

        if (!walkStartPose || fade <= EPSILON) {
          walkStartPose = null;
          lastOutput = neutralOutput();
          return neutralOutput();
        }

        const out = clampOutputs(
          {
            lookYaw: walkStartPose.lookYaw * fade,
            lookPitch: walkStartPose.lookPitch * fade,
            leftArmPitch: walkStartPose.leftArmPitch * fade,
            leftElbowPitch: walkStartPose.leftElbowPitch * fade,
            breathOffset: walkStartPose.breathOffset * fade
          },
          "ease-out"
        );
        lastOutput = out;
        return { ...out };
      }

      // Active idle state
      if (prevMode === "walk" && hasNonZeroOffsets(lastOutput)) {
        resumeStartPose = { ...lastOutput };
        resumeElapsed = 0;
        walkStartPose = null;
        walkEaseElapsed = 0;
      }
      prevMode = "idle";

      if (event && profile.reactions[event]) {
        const spec = profile.reactions[event];
        activeReaction = {
          spec,
          elapsed: 0
        };
      }

      idleClock += safeDt;
      idleWeight = 1 - (1 - idleWeight) * Math.exp(-profile.idleFadeInRate * safeDt);

      while (idleClock >= nextGestureAt) {
        activeIdle = spawnIdleGesture(profile, rng, nextGestureAt, gestureCounter);
        gestureCounter += 1;
        nextGestureAt = activeIdle.endTime + activeIdle.gapAfter;
      }

      // Ambient idle sway and breathing
      const ambYaw = profile.ambientYaw * Math.sin(profile.ambientYawFreq * idleClock + phaseYaw);
      const ambPitch = profile.ambientPitch * Math.sin(profile.ambientPitchFreq * idleClock + phasePitch);
      const ambBreath = profile.breathAmp * Math.sin(2 * Math.PI * profile.breathHz * idleClock + phaseBreath);

      // Scheduled idle gesture
      let gYaw = 0;
      let gPitch = 0;
      let gArm = 0;
      let gElbow = 0;
      let gestureName = "idle";

      if (activeIdle && idleClock >= activeIdle.startTime && idleClock < activeIdle.endTime) {
        const u = (idleClock - activeIdle.startTime) / activeIdle.duration;
        const gEnv = attackHoldRelease(u, activeIdle.attack, activeIdle.release);
        if (gEnv > EPSILON) {
          gYaw = activeIdle.yaw * gEnv * evaluateWave(activeIdle.yawWave, u);
          gPitch = activeIdle.pitch * gEnv * evaluateWave(activeIdle.pitchWave, u);
          const armFactor = gEnv * evaluateWave(activeIdle.armWave, u);
          gArm = activeIdle.arm * armFactor;
          gElbow = activeIdle.elbow * armFactor;
          gestureName = activeIdle.name;
        }
      }

      let lookYaw = (ambYaw + gYaw) * idleWeight;
      let lookPitch = (ambPitch + gPitch) * idleWeight;
      let leftArmPitch = gArm * idleWeight;
      let leftElbowPitch = gElbow * idleWeight;
      let breathOffset = ambBreath * idleWeight;

      // Crossfade any residual walk-out pose cleanly on returning to idle
      if (resumeStartPose) {
        resumeElapsed += safeDt;
        const rFade = 1 - smoothstep(0, RESUME_BLEND_DURATION, resumeElapsed);
        if (rFade <= EPSILON) {
          resumeStartPose = null;
        } else {
          lookYaw += resumeStartPose.lookYaw * rFade;
          lookPitch += resumeStartPose.lookPitch * rFade;
          leftArmPitch += resumeStartPose.leftArmPitch * rFade;
          leftElbowPitch += resumeStartPose.leftElbowPitch * rFade;
          breathOffset += resumeStartPose.breathOffset * rFade;
        }
      }

      // One-frame event pulse reaction
      if (activeReaction) {
        activeReaction.elapsed += safeDt;
        const spec = activeReaction.spec;
        if (activeReaction.elapsed >= spec.duration) {
          activeReaction = null;
        } else {
          const ru = activeReaction.elapsed / spec.duration;
          const rEnv = attackHoldRelease(ru, spec.attack, spec.release);
          if (rEnv > EPSILON) {
            const rYaw = spec.lookYaw * evaluateWave(spec.yawWave, ru);
            const rPitch = spec.lookPitch * evaluateWave(spec.pitchWave, ru);
            const armW = evaluateWave(spec.armWave, ru);
            const rArm = spec.leftArmPitch * armW;
            const rElbow = spec.leftElbowPitch * armW;
            const rBreath = spec.breathOffset;

            lookYaw = lookYaw * (1 - rEnv) + rYaw * rEnv;
            lookPitch = lookPitch * (1 - rEnv) + rPitch * rEnv;
            leftArmPitch = leftArmPitch * (1 - rEnv) + rArm * rEnv;
            leftElbowPitch = leftElbowPitch * (1 - rEnv) + rElbow * rEnv;
            breathOffset = breathOffset * (1 - rEnv) + rBreath * rEnv;
            gestureName = spec.name;
          }
        }
      }

      const out = clampOutputs(
        { lookYaw, lookPitch, leftArmPitch, leftElbowPitch, breathOffset },
        gestureName
      );
      lastOutput = out;
      return { ...out };
    }

    return {
      id: profile.id,
      update
    };
  }

  return {
    LIMITS,
    STATES,
    EVENTS,
    PROFILES,
    create
  };
});
