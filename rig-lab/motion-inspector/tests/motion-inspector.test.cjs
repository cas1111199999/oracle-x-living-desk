"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const RigCore = require("../../rig-lab-core.js");
const MotionCore = require("../motion-inspector-core.js");

test("30 fps frame and time conversion round-trips cleanly across standard clip durations", () => {
  assert.equal(MotionCore.REVIEW_FPS, 30);
  assert.equal(MotionCore.getTotalFrames(1.0), 30);
  assert.equal(MotionCore.getTotalFrames(1.6), 48);
  assert.equal(MotionCore.getTotalFrames(4.0), 120);

  assert.equal(MotionCore.timeToFrame(0.5, 1.0), 15);
  assert.equal(MotionCore.frameToTime(15, 1.0), 0.5);

  // Babylon AnimationGroup frame mapping (e.g. 60 fps or non-zero start frame)
  assert.equal(MotionCore.timeToGroupFrame(0.5, 1.0, 0, 60), 30);
  assert.equal(MotionCore.groupFrameToTime(30, 1.0, 0, 60), 0.5);
  assert.equal(MotionCore.timeToGroupFrame(0.8, 1.6, 10, 106), 58);
  assert.equal(MotionCore.groupFrameToTime(58, 1.6, 10, 106), 0.8);
});

test("single-frame stepping at 30 fps clamps cleanly at start and end boundaries", () => {
  // Stepping backward from 0 stays at frame 0
  const atStart = MotionCore.stepFrame(0, -1, 1.0);
  assert.equal(atStart.available, true);
  assert.equal(atStart.frame, 0);
  assert.equal(atStart.timeSeconds, 0);
  assert.equal(atStart.atStart, true);
  assert.equal(atStart.atEnd, false);

  // Stepping forward one frame from 0 moves to frame 1 (0.033s)
  const frame1 = MotionCore.stepFrame(0, 1, 1.0);
  assert.equal(frame1.frame, 1);
  assert.equal(frame1.timeSeconds, 0.033);
  assert.equal(frame1.atStart, false);

  // Stepping past the end clamps to totalFrames and exact clip duration
  const atEnd = MotionCore.stepFrame(1.0, 1, 1.0);
  assert.equal(atEnd.frame, 30);
  assert.equal(atEnd.timeSeconds, 1.0);
  assert.equal(atEnd.atEnd, true);

  // Fractional duration (0.55s -> 17 frames) clamps time to 0.55s at the final frame
  assert.equal(MotionCore.getTotalFrames(0.55), 17);
  assert.equal(MotionCore.frameToTime(17, 0.55), 0.55);
  assert.equal(MotionCore.frameToTime(99, 0.55), 0.55);
  assert.equal(MotionCore.frameToTime(-5, 0.55), 0);

  // Out-of-bounds scrub values clamp to [0, 1]
  const lowScrub = MotionCore.scrubNormalized(-0.4, 1.6);
  assert.equal(lowScrub.frame, 0);
  assert.equal(lowScrub.timeSeconds, 0);
  const highScrub = MotionCore.scrubNormalized(1.8, 1.6);
  assert.equal(highScrub.frame, 48);
  assert.equal(highScrub.timeSeconds, 1.6);
});

test("missing clips, zero duration, and non-finite inputs produce a clear unavailable timeline state", () => {
  for (const badDuration of [0, -2, NaN, Infinity, null, undefined]) {
    assert.equal(MotionCore.getTotalFrames(badDuration), 0);
    const state = MotionCore.createTimelineState(0.5, badDuration);
    assert.equal(state.available, false);
    assert.equal(state.frame, 0);
    assert.equal(state.totalFrames, 0);
    assert.equal(state.timeSeconds, 0);
    assert.equal(state.durationSeconds, 0);

    const stepped = MotionCore.stepFrame(0.5, 1, badDuration);
    assert.equal(stepped.available, false);
    assert.equal(stepped.frame, 0);
  }
});

test("foot contact overlay handles missing, partial, planted, and lifted LeftFoot/RightFoot nodes", () => {
  // Missing both nodes (matches 3-bone Rig Lab sample)
  const missingBoth = MotionCore.evaluateFootContact({});
  assert.equal(missingBoth.available, false);
  assert.equal(missingBoth.complete, false);
  assert.deepEqual(missingBoth.missingNodes, ["LeftFoot", "RightFoot"]);
  assert.equal(missingBoth.left.status, "unavailable");
  assert.equal(missingBoth.right.status, "unavailable");
  assert.match(missingBoth.summary, /Unavailable/i);

  // Partial rig (only LeftFoot present, RightFoot missing or NaN)
  const partial = MotionCore.evaluateFootContact({
    LeftFoot: { x: -0.1, y: 0.082, z: 0 },
    RightFoot: { x: 0.1, y: NaN, z: 0 }
  }, { soleOffsetMeters: 0.082 });
  assert.equal(partial.available, true);
  assert.equal(partial.complete, false);
  assert.deepEqual(partial.missingNodes, ["RightFoot"]);
  assert.equal(partial.left.inContact, true);
  assert.equal(partial.right.available, false);
  assert.match(partial.summary, /RightFoot/);

  // Calibrated sole offset (operator ankle at 0.082m -> planted at 0.082m, lifted at 0.167m)
  const soleOffset = MotionCore.calibrateSoleOffset(0.082, 0.082);
  assert.equal(soleOffset, 0.082);

  const midStride = MotionCore.evaluateFootContact({
    LeftFoot: { x: -0.108, y: 0.082, z: -0.12 },
    RightFoot: { x: 0.108, y: 0.167, z: 0.14 }
  }, { soleOffsetMeters: soleOffset });
  assert.equal(midStride.complete, true);
  assert.equal(midStride.left.inContact, true);
  assert.equal(midStride.left.clearanceMeters, 0);
  assert.equal(midStride.right.inContact, false);
  assert.equal(midStride.right.clearanceMeters, 0.085);
  assert.match(midStride.summary, /Left foot planted/i);
});

test("camera presets cover front, side, and three-quarter views", () => {
  const front = MotionCore.getCameraPreset("front");
  const side = MotionCore.getCameraPreset("side");
  const threeQuarter = MotionCore.getCameraPreset("three-quarter");

  assert.equal(front.name, "front");
  assert.equal(side.name, "side");
  assert.equal(threeQuarter.name, "three-quarter");
  assert.notEqual(front.alpha, side.alpha);
  assert.notEqual(side.alpha, threeQuarter.alpha);
});

test("reuses RigLabCore sample, validation, and RigSessionManager disposal when switching files", async () => {
  const sample = RigCore.createOriginalTestRigGlb();
  const valid = RigCore.validateGlbBuffer(sample);
  assert.equal(valid.ok, true);

  const session = new RigCore.RigSessionManager();
  const created = [];
  function makeMock(name) {
    const mock = {
      name,
      disposed: false,
      groupStopped: false,
      groupDisposed: false,
      meshes: [{ getTotalVertices: () => 12, isVisible: true }],
      animationGroups: [{
        name: "Walk",
        stop() { mock.groupStopped = true; },
        dispose() { mock.groupDisposed = true; }
      }],
      addAllToScene() {},
      removeAllFromScene() {},
      dispose() { mock.disposed = true; }
    };
    created.push(mock);
    return mock;
  }

  await session.replaceAsset(async () => makeMock("sample"));
  await session.replaceAsset(async () => makeMock("local-glb"));

  assert.equal(session.loadCount, 2);
  assert.equal(session.disposeCount, 1);
  assert.equal(created[0].disposed, true);
  assert.equal(created[0].groupStopped, true);
  assert.equal(created[0].groupDisposed, true);
  assert.equal(created[1].disposed, false);
});
