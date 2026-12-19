(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MotionInspectorCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const REVIEW_FPS = 30;
  const FOOT_NODE_NAMES = Object.freeze(["LeftFoot", "RightFoot"]);
  const DEFAULT_CONTACT_THRESHOLD_METERS = 0.015;
  const MAX_CALIBRATED_SOLE_OFFSET_METERS = 0.16;

  function round3(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.round(value * 1000) / 1000;
  }

  function clamp(value, min, max) {
    if (typeof value !== "number" || !Number.isFinite(value)) return min;
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeFps(fps) {
    return typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? fps : REVIEW_FPS;
  }

  function normalizeDuration(durationSeconds) {
    if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      return 0;
    }
    return durationSeconds;
  }

  /**
   * Returns total review frame count for a clip duration at the review rate (default 30 fps).
   * Returns 0 when duration is missing or non-positive.
   */
  function getTotalFrames(durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    if (dur <= 0) return 0;
    const rate = normalizeFps(fps);
    return Math.max(1, Math.round(dur * rate));
  }

  /**
   * Converts a review frame index to seconds, clamped to [0, durationSeconds].
   */
  function frameToTime(frameIndex, durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    if (dur <= 0) return 0;
    const rate = normalizeFps(fps);
    const total = getTotalFrames(dur, rate);
    const clampedFrame = clamp(Math.round(Number(frameIndex) || 0), 0, total);
    return clamp(clampedFrame / rate, 0, dur);
  }

  /**
   * Converts time in seconds to a review frame index, clamped to [0, totalFrames].
   */
  function timeToFrame(timeSeconds, durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    if (dur <= 0) return 0;
    const rate = normalizeFps(fps);
    const total = getTotalFrames(dur, rate);
    const clampedTime = clamp(Number(timeSeconds) || 0, 0, dur);
    return clamp(Math.round(clampedTime * rate), 0, total);
  }

  /**
   * Maps a review time in seconds to an AnimationGroup's internal frame coordinate [from, to].
   */
  function timeToGroupFrame(timeSeconds, durationSeconds, groupFrom, groupTo) {
    const from = typeof groupFrom === "number" && Number.isFinite(groupFrom) ? groupFrom : 0;
    const to = typeof groupTo === "number" && Number.isFinite(groupTo) ? groupTo : from;
    const dur = normalizeDuration(durationSeconds);
    if (dur <= 0 || to <= from) return from;
    const t = clamp(Number(timeSeconds) || 0, 0, dur) / dur;
    return from + t * (to - from);
  }

  /**
   * Maps an AnimationGroup's internal frame coordinate [from, to] back to seconds in [0, durationSeconds].
   */
  function groupFrameToTime(groupFrame, durationSeconds, groupFrom, groupTo) {
    const from = typeof groupFrom === "number" && Number.isFinite(groupFrom) ? groupFrom : 0;
    const to = typeof groupTo === "number" && Number.isFinite(groupTo) ? groupTo : from;
    const dur = normalizeDuration(durationSeconds);
    if (dur <= 0 || to <= from) return 0;
    const clampedGroupFrame = clamp(Number(groupFrame) || from, from, to);
    const t = (clampedGroupFrame - from) / (to - from);
    return clamp(t * dur, 0, dur);
  }

  /**
   * Builds a complete timeline readout snapshot for a given time and duration.
   */
  function createTimelineState(timeSeconds, durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    const rate = normalizeFps(fps);
    if (dur <= 0) {
      return {
        available: false,
        fps: rate,
        frame: 0,
        totalFrames: 0,
        timeSeconds: 0,
        durationSeconds: 0,
        normalized: 0,
        atStart: true,
        atEnd: true
      };
    }

    const totalFrames = getTotalFrames(dur, rate);
    const clampedTime = clamp(Number(timeSeconds) || 0, 0, dur);
    const frame = timeToFrame(clampedTime, dur, rate);
    return {
      available: true,
      fps: rate,
      frame,
      totalFrames,
      timeSeconds: round3(clampedTime),
      durationSeconds: round3(dur),
      normalized: clamp(clampedTime / dur, 0, 1),
      atStart: frame <= 0,
      atEnd: frame >= totalFrames
    };
  }

  /**
   * Steps the timeline by deltaFrames (e.g., -1 or +1) at the review FPS,
   * clamping cleanly to [0, totalFrames] and [0, durationSeconds].
   */
  function stepFrame(currentTimeSeconds, deltaFrames, durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    const rate = normalizeFps(fps);
    if (dur <= 0) {
      return createTimelineState(0, 0, rate);
    }

    const totalFrames = getTotalFrames(dur, rate);
    const currentFrame = timeToFrame(currentTimeSeconds, dur, rate);
    const delta = Number.isFinite(deltaFrames) ? Math.trunc(deltaFrames) : 0;
    const nextFrame = clamp(currentFrame + delta, 0, totalFrames);
    const nextTime = frameToTime(nextFrame, dur, rate);
    return {
      available: true,
      fps: rate,
      frame: nextFrame,
      totalFrames,
      timeSeconds: round3(nextTime),
      durationSeconds: round3(dur),
      normalized: clamp(nextTime / dur, 0, 1),
      atStart: nextFrame <= 0,
      atEnd: nextFrame >= totalFrames
    };
  }

  /**
   * Converts a normalized scrub ratio in [0, 1] into a clamped timeline state.
   */
  function scrubNormalized(normalized, durationSeconds, fps) {
    const dur = normalizeDuration(durationSeconds);
    const rate = normalizeFps(fps);
    if (dur <= 0) {
      return createTimelineState(0, 0, rate);
    }
    const t = clamp(Number(normalized) || 0, 0, 1);
    return createTimelineState(t * dur, dur, rate);
  }

  /**
   * Computes camera preset angles for right-handed Babylon.js ArcRotateCamera.
   * Characters face +Z in right-handed glTF space.
   */
  function getCameraPreset(viewName) {
    switch (viewName) {
      case "front":
        return { name: "front", label: "Front", alpha: Math.PI / 2, beta: 1.38 };
      case "side":
        return { name: "side", label: "Side", alpha: 0, beta: 1.38 };
      case "three-quarter":
      default:
        return { name: "three-quarter", label: "3/4", alpha: Math.PI / 4, beta: 1.28 };
    }
  }

  /**
   * Calibrates the ankle-to-sole vertical offset from grounded rest-pose foot node Y coordinates.
   * For example, an operator rig whose LeftFoot/RightFoot ankle joints sit at y = 0.082m when
   * the boot sole rests on y = 0 calibrates to 0.082m.
   */
  function calibrateSoleOffset(leftRestY, rightRestY) {
    const candidates = [leftRestY, rightRestY].filter(
      (y) => typeof y === "number" && Number.isFinite(y) && y >= 0 && y <= MAX_CALIBRATED_SOLE_OFFSET_METERS
    );
    if (candidates.length === 0) return 0;
    return round3(Math.min(...candidates));
  }

  function evaluateSingleFoot(nodeName, pos, soleOffsetMeters, thresholdMeters) {
    if (
      !pos ||
      typeof pos.x !== "number" ||
      typeof pos.y !== "number" ||
      typeof pos.z !== "number" ||
      !Number.isFinite(pos.x) ||
      !Number.isFinite(pos.y) ||
      !Number.isFinite(pos.z)
    ) {
      return {
        nodeName,
        available: false,
        inContact: false,
        worldY: null,
        clearanceMeters: null,
        position: null,
        status: "unavailable",
        label: "Unavailable"
      };
    }

    const rawClearance = pos.y - soleOffsetMeters;
    const clearanceMeters = round3(Math.max(0, rawClearance));
    const inContact = rawClearance <= thresholdMeters;
    return {
      nodeName,
      available: true,
      inContact,
      worldY: round3(pos.y),
      clearanceMeters,
      position: { x: round3(pos.x), y: round3(pos.y), z: round3(pos.z) },
      status: inContact ? "contact" : "lifted",
      label: inContact ? "Planted" : "Lifted"
    };
  }

  /**
   * Evaluates LeftFoot and RightFoot ground contact state and produces clear
   * unavailable messaging when either or both nodes are absent.
   */
  function evaluateFootContact(samples, options) {
    const opts = options || {};
    const soleOffset =
      typeof opts.soleOffsetMeters === "number" && Number.isFinite(opts.soleOffsetMeters)
        ? Math.max(0, opts.soleOffsetMeters)
        : 0;
    const threshold =
      typeof opts.thresholdMeters === "number" && Number.isFinite(opts.thresholdMeters) && opts.thresholdMeters >= 0
        ? opts.thresholdMeters
        : DEFAULT_CONTACT_THRESHOLD_METERS;

    const map = samples || {};
    const left = evaluateSingleFoot("LeftFoot", map.LeftFoot, soleOffset, threshold);
    const right = evaluateSingleFoot("RightFoot", map.RightFoot, soleOffset, threshold);

    const missingNodes = [];
    if (!left.available) missingNodes.push("LeftFoot");
    if (!right.available) missingNodes.push("RightFoot");

    let summary;
    if (missingNodes.length === 2) {
      summary = "Unavailable: LeftFoot and RightFoot nodes not found in this GLB.";
    } else if (missingNodes.length === 1) {
      summary = `Partial: ${missingNodes[0]} node not found in this GLB.`;
    } else if (left.inContact && right.inContact) {
      summary = "Double support (both feet planted).";
    } else if (left.inContact) {
      summary = "Left foot planted · Right foot lifted.";
    } else if (right.inContact) {
      summary = "Right foot planted · Left foot lifted.";
    } else {
      summary = "Flight phase (both feet lifted).";
    }

    return {
      available: missingNodes.length < 2,
      complete: missingNodes.length === 0,
      missingNodes,
      soleOffsetMeters: round3(soleOffset),
      thresholdMeters: round3(threshold),
      left,
      right,
      summary
    };
  }

  return {
    REVIEW_FPS,
    FOOT_NODE_NAMES,
    DEFAULT_CONTACT_THRESHOLD_METERS,
    getTotalFrames,
    frameToTime,
    timeToFrame,
    timeToGroupFrame,
    groupFrameToTime,
    createTimelineState,
    stepFrame,
    scrubNormalized,
    getCameraPreset,
    calibrateSoleOffset,
    evaluateFootContact
  };
});
