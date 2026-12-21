const { test } = require("node:test");
const assert = require("node:assert/strict");
const Cam = require("../living/camera-director.js");

test("safeBeta guarantees floor clearance >= 0.18m across extreme upward tilts", () => {
  for (const targetY of [0.55, 0.95, 1.35]) {
    for (const radius of [1.1, 1.8, 2.6]) {
      const beta = Cam.safeBeta(2.4, targetY, radius, 0.18);
      const camY = targetY + radius * Math.cos(beta);
      assert.ok(camY >= 0.18 - 1e-6, `camY=${camY} fell below floor clearance`);
      assert.ok(beta <= 1.88 + 1e-6);
    }
  }
});

test("portraitRadius compensates narrow phone viewports without shrinking desktop", () => {
  assert.equal(Cam.portraitRadius(2.0, 1200, 760), 2.0);
  assert.ok(Cam.portraitRadius(2.0, 390, 844) > 2.6);
});

test("parseIntent maps natural-language camera commands to solo and group presets", () => {
  assert.equal(Cam.parseIntent("get a low angle from below")?.preset, "lowPower");
  assert.equal(Cam.parseIntent("follow from behind")?.preset, "catwalkTrail");
  assert.equal(Cam.parseIntent("close up on her face")?.preset, "highTease");
  assert.equal(Cam.parseIntent("all of you together low angle")?.preset, "groupOrbitLow");
  assert.equal(Cam.parseIntent("orbit around her")?.preset, "curveOrbit");
  assert.equal(Cam.parseIntent("hello there"), null);
});

test("touch override pauses director for 9 seconds and resumes cleanly", () => {
  const dir = Cam.create({ touchPauseSeconds: 9 });
  const agent = { id: "diamond", root: { position: { x: 0, z: 0 }, rotation: { y: 0 } } };
  dir.engage(true, "lowPower");
  assert.ok(dir.computeShot(0.016, agent, [agent], false));

  dir.notifyUserTouch();
  assert.equal(dir.paused, true);
  assert.equal(dir.computeShot(1.0, agent, [agent], false), null);
  assert.equal(dir.computeShot(8.5, agent, [agent], false), null);
  assert.equal(dir.paused, false);
  assert.ok(dir.computeShot(0.016, agent, [agent], false));
});
