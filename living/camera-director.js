// Character-relative glamour and multi-character group camera director.
// Implements 6 solo presets, 3 group presets, floor-safe upward tilt,
// semantic natural-language angle mapping, and 9-second touch override.
(function (root) {
  "use strict";

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const halfLifeAlpha = (dt, h) => (dt > 0 && h > 0 ? 1 - Math.pow(2, -dt / h) : 1);

  const PRESETS = Object.freeze({
    // 6 solo character-relative presets
    catwalkTrail: {
      mode: "solo",
      label: "Catwalk Trail",
      alphaOffset: Math.PI + 0.34,
      beta: 1.56,
      radius: 1.88,
      targetY: 0.98,
      fov: 0.62,
      eyeContact: true
    },
    lowPower: {
      mode: "solo",
      label: "Low Power",
      alphaOffset: 0.24,
      beta: 1.78,
      radius: 2.05,
      targetY: 1.08,
      fov: 0.58,
      eyeContact: true
    },
    highTease: {
      mode: "solo",
      label: "High Tease",
      alphaOffset: 0.14,
      beta: 1.16,
      radius: 1.38,
      targetY: 1.34,
      fov: 0.56,
      eyeContact: true
    },
    revealPan: {
      mode: "solo",
      label: "Reveal Pan",
      alphaOffset: 0.18,
      beta: 1.70,
      endBeta: 1.46,
      radius: 1.62,
      endRadius: 1.24,
      targetY: 0.62,
      endTargetY: 1.44,
      duration: 3.8,
      fov: 0.56,
      eyeContact: true
    },
    curveOrbit: {
      mode: "solo",
      label: "Curve Orbit",
      alphaOffset: 0.0,
      orbitAmp: 1.35,
      orbitSpeed: 0.42,
      beta: 1.58,
      radius: 1.95,
      targetY: 1.06,
      fov: 0.60,
      eyeContact: true
    },
    sideProfile: {
      mode: "solo",
      label: "Side Profile",
      alphaOffset: Math.PI / 2,
      beta: 1.52,
      radius: 1.76,
      targetY: 1.10,
      fov: 0.60,
      eyeContact: false
    },

    // 3 multi-character group presets
    groupShowcase: {
      mode: "group",
      label: "Group Showcase",
      alphaOffset: 0.28,
      orbitAmp: 0.48,
      orbitSpeed: 0.25,
      beta: 1.48,
      radius: 2.85,
      targetY: 1.06,
      fov: 0.62,
      eyeContact: true
    },
    groupOrbitLow: {
      mode: "group",
      label: "Group Low Orbit",
      alphaOffset: 0.0,
      orbitAmp: 1.15,
      orbitSpeed: 0.34,
      beta: 1.74,
      radius: 2.65,
      targetY: 1.04,
      fov: 0.58,
      eyeContact: true
    },
    groupSpeakerCut: {
      mode: "group",
      label: "Speaker Cut",
      alphaOffset: 0.18,
      beta: 1.36,
      radius: 1.28,
      targetY: 1.38,
      fov: 0.56,
      eyeContact: true
    }
  });

  // Floor-safe upward tilt clamp: guarantees camera world Y >= minHeight (0.18m).
  function safeBeta(desiredBeta, targetY, radius, minHeight = 0.18) {
    const r = Math.max(0.4, radius);
    const cosLimit = clamp((minHeight - targetY) / r, -0.95, 0.95);
    const maxBeta = Math.min(1.88, Math.acos(cosLimit));
    return clamp(desiredBeta, 0.45, maxBeta);
  }

  // Portrait phone viewport compensation so full-body shots never crop heads/feet.
  function portraitRadius(baseRadius, width, height) {
    if (!(width > 0) || !(height > 0)) return baseRadius;
    const aspect = width / height;
    if (aspect >= 0.85) return baseRadius;
    const scale = clamp(0.85 / Math.max(aspect, 0.38), 1, 1.52);
    return baseRadius * scale;
  }

  // Compute group bounding-sphere framing for 2..4 operators.
  function groupFrame(agents, speakerId) {
    if (!agents || !agents.length) {
      return { x: 0, y: 1.05, z: 0, span: 0, yaw: 0 };
    }
    let sx = 0, sz = 0, weightSum = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let leadYaw = 0;
    for (const a of agents) {
      const p = a.root?.position || a.position || { x: 0, z: 0 };
      const w = a.id === speakerId ? 1.8 : 1.0;
      sx += p.x * w;
      sz += p.z * w;
      weightSum += w;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
      if (a.id === speakerId || !leadYaw) leadYaw = a.root?.rotation?.y || 0;
    }
    const span = Math.hypot(maxX - minX, maxZ - minZ);
    return { x: sx / weightSum, y: 1.05, z: sz / weightSum, span, yaw: leadYaw };
  }

  // Natural-language semantic intent parser for voice/text camera commands.
  function parseIntent(text) {
    const s = String(text || "").toLowerCase();
    if (!s.trim()) return null;
    if (/\b(group|all of you|everyone|together|squad)\b/.test(s)) {
      if (/\b(low|floor|up|below)\b/.test(s)) return { preset: "groupOrbitLow" };
      if (/\b(close|face|speaker|talk)\b/.test(s)) return { preset: "groupSpeakerCut" };
      return { preset: "groupShowcase" };
    }
    if (/\b(behind|back|rear|from behind|follow|walk)\b/.test(s)) return { preset: "catwalkTrail" };
    if (/\b(low|lower|floor|from below|upward|legs|heels)\b/.test(s)) return { preset: "lowPower" };
    if (/\b(high|above|pov|close|face|eyes|tease|up close)\b/.test(s)) return { preset: "highTease" };
    if (/\b(pan|reveal|head to toe|slowly up|scan)\b/.test(s)) return { preset: "revealPan" };
    if (/\b(orbit|spin|around|circle|360)\b/.test(s)) return { preset: "curveOrbit" };
    if (/\b(side|profile|flank)\b/.test(s)) return { preset: "sideProfile" };
    return null;
  }

  function create(opts) {
    const {
      camera,
      canvas,
      touchPauseSeconds = 9.0,
      minFloorHeight = 0.18
    } = opts || {};

    let active = false;
    let presetName = "curveOrbit";
    let elapsed = 0;
    let pauseTimer = 0;
    let speakerId = null, originalOffset = null;

    function engage(on, initialPreset) {
      active = !!on;pauseTimer=0;
      if (initialPreset && PRESETS[initialPreset]) {
        presetName = initialPreset;
        elapsed = 0;
      }
      if (camera) {
        if(camera.targetScreenOffset){
          if(active&&originalOffset===null)originalOffset=camera.targetScreenOffset.y;
          if(!active&&originalOffset!==null){camera.targetScreenOffset.y=originalOffset;originalOffset=null;}
        }
        camera.upperBetaLimit = active ? 1.88 : 1.52;
      }
    }

    function setPreset(name) {
      if (!Object.hasOwn(PRESETS,name)) return false;
      presetName = name;
      elapsed = 0;
      pauseTimer = 0;
      return true;
    }

    function applyIntent(text) {
      const parsed = parseIntent(text);
      if (!parsed) return null;
      setPreset(parsed.preset);
      return parsed.preset;
    }

    function notifyUserTouch() {
      pauseTimer = touchPauseSeconds;
    }

    function computeShot(dt, targetAgent, groupAgents, reduced) {
      const spec = PRESETS[presetName] || PRESETS.curveOrbit;
      if (!active || reduced) return null;
      if (pauseTimer > 0) {
        pauseTimer = Math.max(0, pauseTimer - dt);
        return null;
      }

      elapsed += dt;
      const isGroup = spec.mode === "group" && Array.isArray(groupAgents) && groupAgents.length > 1;
      let tx = 0, ty = spec.targetY, tz = 0, baseYaw = 0, radius = spec.radius;

      if (isGroup && presetName !== "groupSpeakerCut") {
        const gf = groupFrame(groupAgents, speakerId);
        tx = gf.x;
        tz = gf.z;
        baseYaw = gf.yaw;
        const sphere=root.DeskChoreo?.bounds(groupAgents);
        if(sphere){
          tx=sphere.x;ty=sphere.y;tz=sphere.z;
          const aspect=(canvas?.clientWidth||1200)/(canvas?.clientHeight||760);
          const half=Math.atan(Math.tan(spec.fov*.5)*Math.min(1,aspect));
          radius=Math.max(spec.radius,sphere.radius/Math.sin(half));
        }else radius = Math.max(spec.radius, gf.span * 1.45 + 1.35);
      } else {
        const focus = targetAgent || (groupAgents && groupAgents[0]);
        const p = focus?.root?.position || focus?.position || { x: 0, z: 0 };
        tx = p.x;
        tz = p.z;
        baseYaw = focus?.root?.rotation?.y || 0;
      }

      let beta = spec.beta;
      let alphaOffset = spec.alphaOffset;

      if (presetName === "revealPan") {
        const u = clamp(elapsed / spec.duration, 0, 1);
        const s = u * u * (3 - 2 * u);
        ty = spec.targetY + (spec.endTargetY - spec.targetY) * s;
        beta = spec.beta + (spec.endBeta - spec.beta) * s;
        radius = spec.radius + (spec.endRadius - spec.radius) * s;
      } else if (spec.orbitAmp) {
        alphaOffset += Math.sin(elapsed * spec.orbitSpeed) * spec.orbitAmp;
      }

      const width = canvas?.clientWidth || 1200;
      const height = canvas?.clientHeight || 760;
      if(!isGroup||presetName==="groupSpeakerCut")radius = portraitRadius(radius, width, height);
      // Frame a 2.12 m envelope in the unobscured region. Reveal and face
      // shots deliberately show a detail instead of the full silhouette.
      const bottom=clamp((opts?.panel?.offsetHeight||0)/height+.035,0,.37);
      const top=clamp(62/height,0,.16);
      if(["catwalkTrail","sideProfile","curveOrbit","lowPower"].includes(presetName)){
        ty=.98;
        radius=Math.max(radius,1.06/(Math.tan(spec.fov/2)*(1-top-bottom))+.16);
      }
      beta = safeBeta(beta, ty, radius, minFloorHeight);
      const alpha = Math.PI / 2 - baseYaw + alphaOffset;

      return {
        preset: presetName,
        alpha,
        beta,
        radius,
        screenOffset:(bottom-top)*radius*Math.tan(spec.fov/2),
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        fov: spec.fov,
        eyeContact: spec.eyeContact
      };
    }

    function update(dt, targetAgent, groupAgents, reduced) {
      const shot = computeShot(dt, targetAgent, groupAgents, reduced);
      if (!shot || !camera) return shot;
      const k = halfLifeAlpha(dt, 0.16);
      if(camera.targetScreenOffset)camera.targetScreenOffset.y+=(shot.screenOffset-camera.targetScreenOffset.y)*k;
      camera.alpha += angleDelta(camera.alpha, shot.alpha) * k;
      camera.beta += (shot.beta - camera.beta) * k;
      camera.radius += (shot.radius - camera.radius) * k;
      camera.target.x += (shot.targetX - camera.target.x) * k;
      camera.target.y += (shot.targetY - camera.target.y) * k;
      camera.target.z += (shot.targetZ - camera.target.z) * k;
      if (typeof camera.fov === "number") {
        camera.fov += (shot.fov - camera.fov) * k;
      }
      return shot;
    }

    return {
      engage,
      setPreset,
      applyIntent,
      notifyUserTouch,
      setSpeaker(id) { speakerId = id || null; },
      computeShot,
      update,
      get active() { return active; },
      get preset() { return presetName; },
      get paused() { return pauseTimer > 0; }
    };
  }

  const api = { PRESETS, safeBeta, portraitRadius, groupFrame, parseIntent, create };
  root.DeskCameraDirector = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
