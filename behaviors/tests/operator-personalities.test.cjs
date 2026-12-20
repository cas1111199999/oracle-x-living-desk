"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const OperatorPersonalities = require("../operator-personalities.js");

const OPERATORS = ["diamond", "ruby", "emerald", "amethyst"];
const NUMERIC_KEYS = ["lookYaw", "lookPitch", "leftArmPitch", "leftElbowPitch", "breathOffset"];
const ALLOWED_KEYS = [...NUMERIC_KEYS, "gesture"].sort();

function assertWithinBounds(sample, label) {
  assert.deepEqual(Object.keys(sample).sort(), ALLOWED_KEYS, `${label}: unexpected keys`);
  for (const key of NUMERIC_KEYS) {
    assert.equal(typeof sample[key], "number", `${label}: ${key} must be numeric`);
    assert.ok(Number.isFinite(sample[key]), `${label}: ${key} must be finite`);
    assert.ok(!Object.is(sample[key], -0), `${label}: ${key} must not be -0`);
  }
  assert.ok(Math.abs(sample.lookYaw) <= 0.3, `${label}: lookYaw out of bounds (${sample.lookYaw})`);
  assert.ok(Math.abs(sample.lookPitch) <= 0.3, `${label}: lookPitch out of bounds (${sample.lookPitch})`);
  assert.ok(Math.abs(sample.leftArmPitch) <= 0.45, `${label}: leftArmPitch out of bounds (${sample.leftArmPitch})`);
  assert.ok(Math.abs(sample.leftElbowPitch) <= 0.45, `${label}: leftElbowPitch out of bounds (${sample.leftElbowPitch})`);
  assert.ok(Math.abs(sample.breathOffset) <= 0.004, `${label}: breathOffset out of bounds (${sample.breathOffset})`);
  assert.equal(typeof sample.gesture, "string", `${label}: gesture must be string`);
  assert.ok(sample.gesture.length > 0 && sample.gesture.length <= 32, `${label}: gesture should be a short name`);
}

function assertNeutral(sample, label) {
  assertWithinBounds(sample, label);
  for (const key of NUMERIC_KEYS) {
    assert.equal(sample[key], 0, `${label}: expected ${key} === 0`);
  }
  assert.equal(sample.gesture, "neutral", `${label}: expected neutral gesture`);
}

test("exposes create(id, seed) in Node and attaches window.OperatorPersonalities in browser globals", () => {
  assert.equal(typeof OperatorPersonalities.create, "function");

  const source = readFileSync(join(__dirname, "..", "operator-personalities.js"), "utf8");
  const sandbox = { window: null };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  runInNewContext(source, sandbox);

  assert.ok(sandbox.OperatorPersonalities && typeof sandbox.OperatorPersonalities.create === "function");
  const inst = sandbox.OperatorPersonalities.create("diamond", 7);
  const out = inst.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
  assertWithinBounds(out, "browser global sample");
});

test("determinism: identical (id, seed) replays bit-for-bit; different seeds diverge; seed 0 is distinct", () => {
  for (const id of OPERATORS) {
    const a = OperatorPersonalities.create(id, 42);
    const b = OperatorPersonalities.create(id, 42);
    const c = OperatorPersonalities.create(id, 99);
    const zeroA = OperatorPersonalities.create(id, 0);
    const zeroB = OperatorPersonalities.create(id, 0);
    const def = OperatorPersonalities.create(id);

    let divergedFrom99 = false;
    let divergedFromDefault = false;

    for (let i = 0; i < 180; i++) {
      const event = i === 45 ? "momentum" : i === 110 ? "risk" : null;
      const ctx = { state: "idle", event, reducedMotion: false };
      const outA = a.update(1 / 30, ctx);
      const outB = b.update(1 / 30, ctx);
      const outC = c.update(1 / 30, ctx);
      const outZ1 = zeroA.update(1 / 30, ctx);
      const outZ2 = zeroB.update(1 / 30, ctx);
      const outDef = def.update(1 / 30, ctx);

      assert.deepEqual(outA, outB, `${id} frame ${i} must be deterministic`);
      assert.deepEqual(outZ1, outZ2, `${id} seed 0 frame ${i} must be deterministic`);
      if (Math.abs(outA.lookYaw - outC.lookYaw) > 1e-4) divergedFrom99 = true;
      if (Math.abs(outZ1.lookYaw - outDef.lookYaw) > 1e-4) divergedFromDefault = true;
    }

    assert.equal(divergedFrom99, true, `${id}: different seeds should vary idle motion`);
    assert.equal(divergedFromDefault, true, `${id}: seed 0 should not fall back to default seed`);
  }
});

test("frame-rate consistency across 20, 30, and 60 Hz during idle, event pulses, and walk ease-out", () => {
  function runTimeline(id, hz) {
    const dt = 1 / hz;
    const inst = OperatorPersonalities.create(id, 1337);
    const snapshots = {};

    function advance(seconds, state, firstFrameEvent) {
      const steps = Math.round(seconds * hz);
      let last;
      for (let i = 0; i < steps; i++) {
        const event = i === 0 ? firstFrameEvent : null;
        last = inst.update(dt, { state, event, reducedMotion: false });
        assertWithinBounds(last, `${id}@${hz}Hz`);
      }
      return last;
    }

    // All segment lengths are multiples of 0.1s so 20, 30, and 60 Hz land on identical timestamps.
    snapshots.idle1 = advance(1.0, "idle", null);
    snapshots.idle2 = advance(1.0, "idle", null);
    snapshots.riskMid = advance(0.4, "idle", "risk");
    snapshots.riskDone = advance(1.2, "idle", null);
    snapshots.walkMid = advance(0.1, "navigate", null);
    snapshots.walkDone = advance(0.3, "navigate", null);
    return snapshots;
  }

  for (const id of OPERATORS) {
    const s20 = runTimeline(id, 20);
    const s30 = runTimeline(id, 30);
    const s60 = runTimeline(id, 60);

    for (const checkpoint of Object.keys(s30)) {
      for (const key of NUMERIC_KEYS) {
        const tol = key === "breathOffset" ? 1e-5 : 1e-3;
        assert.ok(
          Math.abs(s20[checkpoint][key] - s60[checkpoint][key]) <= tol,
          `${id} ${checkpoint}.${key}: 20Hz (${s20[checkpoint][key]}) vs 60Hz (${s60[checkpoint][key]})`
        );
        assert.ok(
          Math.abs(s30[checkpoint][key] - s60[checkpoint][key]) <= tol,
          `${id} ${checkpoint}.${key}: 30Hz (${s30[checkpoint][key]}) vs 60Hz (${s60[checkpoint][key]})`
        );
      }
      assert.equal(s20[checkpoint].gesture, s60[checkpoint].gesture, `${id} ${checkpoint} gesture mismatch`);
      assert.equal(s30[checkpoint].gesture, s60[checkpoint].gesture, `${id} ${checkpoint} gesture mismatch`);
    }
    assertNeutral(s60.walkDone, `${id} walk ease-out settled`);
  }
});

test("bounds hold under long runs, all events, state transitions, and invalid dt inputs", () => {
  for (const id of OPERATORS) {
    const inst = OperatorPersonalities.create(id, 77);
    const events = [null, "momentum", "risk", "docked", "unknown-event"];
    const states = ["idle", "navigate", "depart", "orient", "reach"];

    for (let i = 0; i < 600; i++) {
      const state = i % 90 < 60 ? "idle" : states[i % states.length];
      const event = i % 37 === 0 ? events[(i / 37) % events.length] : null;
      const out = inst.update(1 / 30, { state, event, reducedMotion: false });
      assertWithinBounds(out, `${id} stress ${i}`);
    }

    for (const badDt of [0, -0.5, NaN, Infinity, -Infinity, 1000]) {
      const out = inst.update(badDt, { state: "idle", event: null, reducedMotion: false });
      assertWithinBounds(out, `${id} badDt=${badDt}`);
    }
  }
});

test("four operators exhibit distinct idle behavior and distinct event reactions", () => {
  const summaries = {};
  for (const id of OPERATORS) {
    const inst = OperatorPersonalities.create(id, 5);
    const gestures = new Set();
    let maxYaw = 0;
    let minPitch = 0;
    let maxBreath = 0;
    let transitions = 0;
    let lastGesture = "";

    for (let i = 0; i < 360; i++) {
      const out = inst.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
      assertWithinBounds(out, `${id} idle ${i}`);
      gestures.add(out.gesture);
      if (out.gesture !== lastGesture) {
        transitions += 1;
        lastGesture = out.gesture;
      }
      maxYaw = Math.max(maxYaw, Math.abs(out.lookYaw));
      minPitch = Math.min(minPitch, out.lookPitch);
      maxBreath = Math.max(maxBreath, Math.abs(out.breathOffset));
    }

    summaries[id] = { gestures, maxYaw, minPitch, maxBreath, transitions };
  }

  assert.ok(summaries.diamond.gestures.has("scan-room"), "Diamond should scan the room");
  assert.ok(summaries.diamond.maxYaw > summaries.emerald.maxYaw, "Diamond scan should be broader than cautious Emerald");
  assert.ok(summaries.ruby.transitions > summaries.emerald.transitions, "Ruby should be quicker than measured Emerald");
  assert.ok(summaries.ruby.maxBreath > summaries.emerald.maxBreath, "Ruby should have more energetic breathing than Emerald");
  assert.ok(summaries.amethyst.gestures.has("curious-peek"), "Amethyst should display curious idle gestures");
  assert.ok(summaries.amethyst.minPitch < -0.05, "Amethyst should exhibit curious upward look pitch");

  // Event reaction distinctness across all 3 events
  for (const evt of ["momentum", "risk", "docked"]) {
    const names = new Set();
    for (const id of OPERATORS) {
      const base = OperatorPersonalities.create(id, 11);
      const reacted = OperatorPersonalities.create(id, 11);

      for (let i = 0; i < 30; i++) {
        base.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
        reacted.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
      }

      let maxDiff = 0;
      let sawReactionGesture = null;
      for (let i = 0; i < 15; i++) {
        const b = base.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
        const r = reacted.update(1 / 30, { state: "idle", event: i === 0 ? evt : null, reducedMotion: false });
        assertWithinBounds(r, `${id} ${evt} step ${i}`);
        if (i === 5) sawReactionGesture = r.gesture;
        for (const key of NUMERIC_KEYS) {
          maxDiff = Math.max(maxDiff, Math.abs(r[key] - b[key]));
        }
      }

      assert.ok(maxDiff > 0.02, `${id} must visibly react to "${evt}" pulse (maxDiff=${maxDiff})`);
      assert.ok(sawReactionGesture && sawReactionGesture !== "idle", `${id} should report reaction gesture for "${evt}"`);
      names.add(sawReactionGesture);
    }
    assert.equal(names.size, 4, `all four operators should have distinct "${evt}" reaction gesture names`);
  }
});

test("neutral states return exact zero offsets during reach, orient, and reducedMotion", () => {
  for (const id of OPERATORS) {
    const inst = OperatorPersonalities.create(id, 19);
    // Warm up into an active reaction so offsets are guaranteed non-zero
    let active;
    for (let i = 0; i < 12; i++) {
      active = inst.update(1 / 30, { state: "idle", event: i === 0 ? "risk" : null, reducedMotion: false });
    }
    assert.ok(Math.abs(active.lookYaw) > 0.02 || Math.abs(active.leftArmPitch) > 0.02);

    assertNeutral(inst.update(1 / 30, { state: "reach", event: "docked", reducedMotion: false }), `${id} reach`);
    assertNeutral(inst.update(1 / 30, { state: "orient", event: "risk", reducedMotion: false }), `${id} orient`);
    assertNeutral(inst.update(1 / 30, { state: "idle", event: "momentum", reducedMotion: true }), `${id} reducedMotion`);
  }
});

test("eases smoothly out of active gestures before walking (navigate and depart)", () => {
  for (const walkState of ["navigate", "depart"]) {
    const inst = OperatorPersonalities.create("ruby", 21);
    let peak;
    for (let i = 0; i < 10; i++) {
      peak = inst.update(1 / 30, { state: "idle", event: i === 0 ? "momentum" : null, reducedMotion: false });
    }
    const peakMag = Math.abs(peak.leftArmPitch);
    assert.ok(peakMag > 0.1, `expected active arm gesture before ${walkState}, got ${peakMag}`);

    // First walking frame should ease smoothly rather than snapping abruptly to 0
    const step1 = inst.update(1 / 30, { state: walkState, event: null, reducedMotion: false });
    assertWithinBounds(step1, `${walkState} step1`);
    assert.equal(step1.gesture, "ease-out");
    assert.ok(Math.abs(step1.leftArmPitch) > 0 && Math.abs(step1.leftArmPitch) < peakMag);

    // Magnitude should decrease monotonically and settle to exact neutral within 0.35s
    let prevMag = Math.abs(step1.leftArmPitch);
    let finalOut = step1;
    for (let i = 0; i < 12; i++) {
      finalOut = inst.update(1 / 30, { state: walkState, event: null, reducedMotion: false });
      const mag = Math.abs(finalOut.leftArmPitch);
      assert.ok(mag <= prevMag + 1e-12, `${walkState} ease-out must decrease monotonically`);
      prevMag = mag;
    }
    assertNeutral(finalOut, `${walkState} settled`);
  }
});

test("independent agents never share mutable state", () => {
  const agentA = OperatorPersonalities.create("diamond", 100);
  const agentB = OperatorPersonalities.create("diamond", 100);
  const control = OperatorPersonalities.create("diamond", 100);

  for (let i = 0; i < 60; i++) {
    // Mutate agentA with events, walking, and reducedMotion; agentB stays in steady idle
    const ctxA =
      i === 10
        ? { state: "idle", event: "risk", reducedMotion: false }
        : i >= 25 && i < 35
          ? { state: "navigate", event: null, reducedMotion: false }
          : i === 40
            ? { state: "reach", event: null, reducedMotion: true }
            : { state: "idle", event: null, reducedMotion: false };

    const outA = agentA.update(1 / 30, ctxA);
    // Mutate returned object to verify internal state is isolated from caller writes
    outA.lookYaw = 999;

    const outB = agentB.update(1 / 30, { state: "idle", event: null, reducedMotion: false });
    const outCtrl = control.update(1 / 30, { state: "idle", event: null, reducedMotion: false });

    assert.deepEqual(outB, outCtrl, `frame ${i}: agentB must remain unaffected by agentA`);
  }
});
