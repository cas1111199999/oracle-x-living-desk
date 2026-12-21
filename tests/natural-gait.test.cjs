const { test } = require("node:test");
const assert = require("node:assert/strict");
const Gait = require("../living/natural-gait.js");

test("asymmetric swingLift peaks early after push-off and grounds at endpoints", () => {
  assert.equal(Gait.swingLift(0), 0);
  assert.equal(Gait.swingLift(1), 0);
  assert.ok(Gait.swingLift(0.32) > 0.95);
  assert.ok(Gait.swingLift(0.32) > Gait.swingLift(0.65));
});

test("4-phase footRoll covers pushoff, heelstrike, stance heellift, and reduced motion", () => {
  const push = Gait.footRoll({ isSwinging: true, progress: 0.05, speed: 1.0 });
  assert.equal(push.phase, "pushoff");
  assert.ok(push.anklePitch > 0.15 && push.ballPitch < -0.15);

  const strike = Gait.footRoll({ isSwinging: true, progress: 0.92, speed: 1.0 });
  assert.equal(strike.phase, "heelstrike");
  assert.ok(strike.anklePitch < -0.05);

  const lift = Gait.footRoll({ isSwinging: false, progress: 0.92, speed: 1.0 });
  assert.equal(lift.phase, "heellift");
  assert.ok(lift.anklePitch > 0.05 && lift.ballPitch < -0.05);

  const reduced = Gait.footRoll({ isSwinging: true, progress: 0.2, speed: 1.2, heelPitchOffset: 0.12, reduced: true });
  assert.equal(reduced.liftNorm, 0);
  assert.equal(reduced.ballPitch, 0);
  assert.equal(reduced.anklePitch, 0.12);
});

test("spineWave distributes pelvis-ribcage dissociation across 5 segments", () => {
  const w = Gait.spineWave({
    phase: 8,
    pelvisYaw: 0.12,
    pelvisRoll: 0.08,
    chestYaw: -0.14,
    chestRoll: -0.06,
    walkWeight: 1,
    stance: 0.4,
    speed: 1.3
  });
  assert.equal(w.segments.length, 5);
  for (const seg of w.segments) {
    assert.ok(Number.isFinite(seg.yaw) && Number.isFinite(seg.pitch) && Number.isFinite(seg.roll));
  }
  assert.ok(w.headCounterYaw > 0);

  const zero = Gait.spineWave({ phase: 8, pelvisYaw: 0.2, walkWeight: 1, reduced: true });
  assert.equal(zero.pelvisPitch, 0);
  assert.ok(zero.segments.every((s) => s.yaw === 0 && s.pitch === 0 && s.roll === 0));
});

test("secondary physics solver auto-discovers chains and stays bounded across 20/30/60/120 Hz", () => {
  const hairRoot = { name: "src_Hair_Root_01" };
  const joints = {
    src_Hair_Root_01: hairRoot,
    src_Hair_02: { name: "src_Hair_02", parent: hairRoot },
    src_Skirt_Front: { name: "src_Skirt_Front" },
    src_Breast_L: { name: "src_Breast_L" },
    src_Glute_R: { name: "src_Glute_R" },
    src_spine_01: { name: "src_spine_01" }
  };

  const chains = Gait.discoverSecondaryChains(joints);
  assert.equal(chains.hair.length, 1);
  assert.equal(chains.cloth.length, 1);
  assert.equal(chains.chest.length, 1);
  assert.equal(chains.glute.length, 1);

  for (const hz of [20, 30, 60, 120]) {
    const solver = Gait.createSecondarySolver(joints);
    assert.equal(solver.count, 4);
    let out = [];
    for (let i = 0; i < hz; i++) {
      const t = i / hz;
      out = solver.step(1 / hz, { speed: 1.2, pelvisY: 0.95 + 0.03 * Math.sin(t * 10), yaw: t * 0.8 }, false);
    }
    assert.equal(out.length, 4);
    for (const o of out) {
      assert.ok(Math.abs(o.pitch) <= 0.42 && Math.abs(o.yaw) <= 0.34 && Math.abs(o.roll) <= 0.28);
    }
    const reset = solver.step(1 / hz, { speed: 1.2, pelvisY: 1, yaw: 1 }, true);
    assert.ok(reset.every((o) => o.pitch === 0 && o.yaw === 0 && o.roll === 0));
  }
});

test("createContinuousPhase decays walkWeight smoothly on stop without snapping", () => {
  const cp = Gait.createContinuousPhase();
  for (let i = 0; i < 30; i++) {
    cp.step(1 / 60, { isSwinging: true, swingSide: -1, swingProgress: i / 30, speed: 1.1 });
  }
  const activeWeight = cp.walkWeight;
  assert.ok(activeWeight > 0.7);
  const next = cp.step(1 / 60, { isSwinging: false, speed: 0 });
  assert.ok(next.walkWeight > 0 && next.walkWeight < activeWeight);
});
