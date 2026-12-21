// Natural gait biomechanics, 4-phase foot roll, pelvis-ribcage wave lag,
// and frame-rate-independent universal secondary/jiggle spring physics.
(function (root) {
  "use strict";

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const unit = (x) => clamp(x, 0, 1);
  const smooth = (x) => {
    const t = unit(x);
    return t * t * (3 - 2 * t);
  };
  const halfLifeAlpha = (dt, halfLife) => {
    if (!(dt > 0) || !(halfLife > 0)) return 1;
    return 1 - Math.pow(2, -dt / halfLife);
  };

  // Asymmetric foot-swing lift curve peaking early (~t=0.31) after push-off
  // and gliding low into heel-strike, eliminating symmetric pogo-stick motion.
  const PEAK_NORM = Math.pow(0.317, 0.72) * Math.pow(1 - 0.317, 1.55);
  function swingLift(t) {
    const u = unit(t);
    if (u <= 0 || u >= 1) return 0;
    return clamp((Math.pow(u, 0.72) * Math.pow(1 - u, 1.55)) / PEAK_NORM, 0, 1);
  }

  // 4-phase anatomical foot roll:
  //   Stance early (0.00-0.16): heel-strike roll-down
  //   Stance mid   (0.16-0.78): flat weight-bearing support
  //   Stance late  (0.78-1.00): pre-swing heel lift + toe peel
  //   Swing        (0.00-1.00): push-off plantarflexion -> glide -> heel-strike dorsiflexion
  function footRoll(opts) {
    const {
      isSwinging = false,
      progress = 0,
      speed = 0,
      heelPitchOffset = 0,
      reduced = false
    } = opts || {};
    if (reduced) {
      return { liftNorm: 0, anklePitch: heelPitchOffset, ballPitch: 0, phase: "flat" };
    }
    const t = unit(progress);
    const amp = clamp(speed / 0.85, 0, 1);
    let ankle = 0;
    let ball = 0;
    let liftNorm = 0;
    let phase = "stance";

    if (isSwinging) {
      liftNorm = swingLift(t);
      if (t < 0.28) {
        const u = 1 - smooth(t / 0.28);
        ankle = (0.09 + 0.13 * u) * amp;
        ball = (-0.06 - 0.18 * u) * amp;
        phase = "pushoff";
      } else if (t < 0.74) {
        const u = smooth((t - 0.28) / 0.46);
        ankle = (0.09 * (1 - u) - 0.04 * u) * amp;
        ball = -0.06 * (1 - u) * amp;
        phase = "midswing";
      } else {
        const u = smooth((t - 0.74) / 0.26);
        ankle = (-0.04 - 0.10 * u) * amp;
        ball = 0.05 * u * amp;
        phase = "heelstrike";
      }
    } else {
      if (t < 0.16) {
        const u = 1 - smooth(t / 0.16);
        ankle = -0.14 * u * amp;
        ball = 0.05 * u * amp;
        phase = "rolldown";
      } else if (t > 0.78) {
        const u = smooth((t - 0.78) / 0.22);
        ankle = 0.22 * u * amp;
        ball = -0.24 * u * amp;
        phase = "heellift";
      }
    }

    return {
      liftNorm,
      anklePitch: clamp(ankle + heelPitchOffset, -0.45, 0.65),
      ballPitch: clamp(ball, -0.55, 0.35),
      phase
    };
  }

  // Distributes pelvis-to-ribcage dissociation across spine_01..05 with progressive
  // phase lag so hips lead and shoulders counterbalance into a natural S-curve.
  const SPINE_WEIGHTS = [0.18, 0.22, 0.22, 0.20, 0.18];
  function spineWave(opts) {
    const {
      phase = 0,
      pelvisYaw = 0,
      pelvisRoll = 0,
      chestYaw = 0,
      chestRoll = 0,
      walkWeight = 0,
      stance = 0,
      speed = 0,
      reduced = false
    } = opts || {};

    if (reduced) {
      return {
        pelvisPitch: 0,
        segments: SPINE_WEIGHTS.map(() => ({ yaw: 0, pitch: 0, roll: 0 })),
        headCounterYaw: 0,
        headCounterRoll: 0
      };
    }

    const rad = (phase / 32) * Math.PI * 2;
    const totalYaw = chestYaw - pelvisYaw;
    const totalRoll = chestRoll - pelvisRoll;
    const forwardLean = 0.055 * smooth((speed - 0.9) / 1.1) - 0.035 * Math.abs(stance);
    const pelvisPitch = (0.032 * Math.sin(rad * 2) * walkWeight) + 0.025 * Math.abs(stance);

    const segments = SPINE_WEIGHTS.map((w, i) => {
      const lag = i * 0.38;
      const waveYaw = Math.sin(rad - lag) * 0.035 * walkWeight * w;
      const waveRoll = Math.cos(rad - lag) * 0.024 * walkWeight * w;
      return {
        yaw: clamp(totalYaw * w + waveYaw, -0.22, 0.22),
        pitch: clamp(forwardLean * w + 0.012 * Math.cos(rad * 2 - lag) * walkWeight * w, -0.15, 0.18),
        roll: clamp(totalRoll * w + waveRoll, -0.18, 0.18)
      };
    });

    return {
      pelvisPitch: clamp(pelvisPitch, -0.12, 0.14),
      segments,
      headCounterYaw: clamp(-chestYaw * 0.65, -0.35, 0.35),
      headCounterRoll: clamp(-chestRoll * 0.72, -0.22, 0.22)
    };
  }

  // Auto-discover secondary motion chains across native UE5 and modded rigs
  // (including Universal Jiggle Physics & character-specific physics variants).
  const CHAIN_RULES = [
    {
      kind: "hair",
      pattern: /^src_(?:m_)?(?:hair|ponytail|bang|braid|ahoge|lock)/i,
      halfLife: 0.13,
      maxPitch: 0.42,
      maxYaw: 0.34,
      maxRoll: 0.28,
      verticalGain: 0.45,
      windGain: 0.85,
      turnGain: 0.72
    },
    {
      kind: "cloth",
      pattern: /^src_(?:m_)?(?:cloth|skirt|cape|coat|cloak|ribbon|strap|dress|hem|scarf|sash|tail)/i,
      halfLife: 0.15,
      maxPitch: 0.38,
      maxYaw: 0.30,
      maxRoll: 0.26,
      verticalGain: 0.38,
      windGain: 0.92,
      turnGain: 0.68
    },
    {
      kind: "chest",
      pattern: /^src_(?:m_)?(?:breast|boob|bust|pec|chest_jiggle|jiggle_chest|jiggle_breast)/i,
      halfLife: 0.085,
      maxPitch: 0.16,
      maxYaw: 0.08,
      maxRoll: 0.12,
      verticalGain: 1.05,
      windGain: 0.18,
      turnGain: 0.34
    },
    {
      kind: "glute",
      pattern: /^src_(?:m_)?(?:glute|butt|hip_jiggle|thigh_jiggle|cheek_jiggle|jiggle_hip)/i,
      halfLife: 0.095,
      maxPitch: 0.11,
      maxYaw: 0.06,
      maxRoll: 0.09,
      verticalGain: 0.78,
      windGain: 0.12,
      turnGain: 0.28
    }
  ];

  function discoverSecondaryChains(joints) {
    const found = { hair: [], cloth: [], chest: [], glute: [] };
    if (!joints || typeof joints !== "object") return found;
    for (const [name, node] of Object.entries(joints)) {
      if (!node) continue;
      for (const rule of CHAIN_RULES) {
        if (!rule.pattern.test(name)) continue;
        // Skip child links of an already-matched chain so root links drive the cascade cleanly.
        const parentName = node.parent?.name || "";
        if (parentName && rule.pattern.test(parentName)) break;
        const side = /_l(?:_|$)|left/i.test(name) ? -1 : /_r(?:_|$)|right/i.test(name) ? 1 : 0;
        found[rule.kind].push({ name, node, side, rule });
        break;
      }
    }
    return found;
  }

  // Exact analytical critically-damped spring per axis, frame-rate independent.
  function createAxisSpring(rate) {
    let x = 0;
    let v = 0;
    return function step(goal, dt, reset) {
      if (reset || !(dt > 0)) {
        if (reset) { x = 0; v = 0; }
        return x;
      }
      const d = x - goal;
      const c = v + rate * d;
      const k = Math.exp(-rate * dt);
      x = goal + (d + c * dt) * k;
      v = (v - rate * c * dt) * k;
      return x;
    };
  }

  // Universal secondary physics solver driven by root speed, linear accel,
  // yaw angular velocity, and pelvis vertical acceleration (step impacts / bounce).
  function createSecondarySolver(joints, options) {
    const chains = discoverSecondaryChains(joints);
    const intensity = clamp(options?.intensity ?? 1, 0, 1.5);
    const allEntries = [...chains.hair, ...chains.cloth, ...chains.chest, ...chains.glute];
    const springs = allEntries.map((entry) => {
      const rate = Math.LN2 / entry.rule.halfLife;
      return {
        entry,
        pitch: createAxisSpring(rate),
        yaw: createAxisSpring(rate * 0.92),
        roll: createAxisSpring(rate * 0.96)
      };
    });

    let lastY = null;
    let lastVy = 0;
    let lastSpeed = 0;
    let lastYaw = null;

    function step(dt, state, reduced) {
      if (reduced || !(dt > 0)) {
        if (reduced) {
          lastY = null;
          lastVy = 0;
          lastSpeed = 0;
          lastYaw = null;
        }
        return springs.map((s) => ({
          name: s.entry.name,
          kind: s.entry.rule.kind,
          node: s.entry.node,
          yaw: s.yaw(0, dt, reduced),
          pitch: s.pitch(0, dt, reduced),
          roll: s.roll(0, dt, reduced)
        }));
      }

      const speed = state?.speed || 0;
      const y = state?.pelvisY ?? 0;
      const yaw = state?.yaw ?? 0;
      const recoil = state?.recoil || 0;

      const vy = lastY === null ? 0 : (y - lastY) / dt;
      const ay = clamp((vy - lastVy) / dt, -14, 14);
      const ax = clamp((speed - lastSpeed) / dt, -10, 10);
      let dYaw = lastYaw === null ? 0 : yaw - lastYaw;
      if (dYaw > Math.PI) dYaw -= Math.PI * 2;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const turnRate = clamp(dYaw / dt, -8, 8);

      lastY = y;
      lastVy = vy;
      lastSpeed = speed;
      lastYaw = yaw;

      const wind = clamp(0.11 * speed + 0.018 * ax + 0.10 * recoil, -0.32, 0.35);
      const bounce = clamp(-0.022 * ay, -0.24, 0.24);

      return springs.map((s) => {
        const r = s.entry.rule;
        const side = s.entry.side;
        const goalPitch = clamp((wind * r.windGain + bounce * r.verticalGain) * intensity, -r.maxPitch, r.maxPitch);
        const goalYaw = clamp((-0.036 * turnRate * r.turnGain) * intensity, -r.maxYaw, r.maxYaw);
        const goalRoll = clamp((0.028 * turnRate * r.turnGain + side * bounce * 0.25) * intensity, -r.maxRoll, r.maxRoll);
        return {
          name: s.entry.name,
          kind: r.kind,
          node: s.entry.node,
          yaw: clamp(s.yaw(goalYaw, dt, false), -r.maxYaw, r.maxYaw),
          pitch: clamp(s.pitch(goalPitch, dt, false), -r.maxPitch, r.maxPitch),
          roll: clamp(s.roll(goalRoll, dt, false), -r.maxRoll, r.maxRoll)
        };
      });
    }

    return {
      chains,
      count: allEntries.length,
      step
    };
  }

  // Smooth phase-continuous stride state wrapper preventing phase snaps on stop/start.
  function createContinuousPhase() {
    let phase = 0;
    let walkWeight = 0;
    let stanceProgress = 0.5;
    let lastSwinging = false;

    return {
      step(dt, opts) {
        const {
          isSwinging = false,
          swingSide = -1,
          swingProgress = 0,
          speed = 0,
          active = true,
          reduced = false
        } = opts || {};

        if (reduced || !active) {
          walkWeight += (0 - walkWeight) * halfLifeAlpha(dt, 0.14);
          if (reduced) { walkWeight = 0; stanceProgress = 0.5; }
          return { phase, walkWeight, stanceProgress };
        }

        const targetWalk = clamp((speed - 0.06) / 0.62, 0, 1);
        walkWeight += (targetWalk - walkWeight) * halfLifeAlpha(dt, 0.09);

        if (isSwinging) {
          const targetPhase = (swingSide > 0 ? 16 : 0) + 16 * unit(swingProgress);
          let delta = targetPhase - phase;
          if (delta > 16) delta -= 32;
          if (delta < -16) delta += 32;
          phase = (phase + delta * halfLifeAlpha(dt, 0.035) + 32) % 32;
          stanceProgress = 0;
        } else {
          if (lastSwinging) stanceProgress = 0;
          stanceProgress = unit(stanceProgress + dt * (1.2 + speed * 1.4));
        }

        lastSwinging = isSwinging;
        return { phase, walkWeight, stanceProgress };
      },
      get phase() { return phase; },
      get walkWeight() { return walkWeight; }
    };
  }

  const api = {
    halfLifeAlpha,
    swingLift,
    footRoll,
    spineWave,
    discoverSecondaryChains,
    createSecondarySolver,
    createContinuousPhase
  };

  root.DeskNaturalGait = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
