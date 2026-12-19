// Reconstruct the wrist position independently from the joint rotations.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const html = readFileSync(join(__dirname, "..", "index.html"), "utf8");
const source = html.slice(html.indexOf("const UPPER ="), html.indexOf("function transferSignal"));
const { armAngles, smooth, UPPER, LOWER } = runInNewContext(source + "\n({armAngles,smooth,UPPER,LOWER})");

test("the wrist reaches both ports and follows the signal arc", () => {
  for (const offsetX of [-0.035, 0, 0.035]) {
    for (const offsetZ of [-0.035, 0, 0.035]) {
      for (let step = 0; step <= 100; step++) {
        const t = smooth(step / 100);
        const x = 0.10 - 0.38 * t + offsetX;
        const y = -0.13 - 0.03 * t + 0.14 * Math.sin(Math.PI * t);
        const z = 0.43 - 0.07 * t + offsetZ;
        const { yaw, pitch, bend } = armAngles(x, y, z);
        const forward = -UPPER * Math.sin(pitch) - LOWER * Math.sin(pitch + bend);
        const height = -UPPER * Math.cos(pitch) - LOWER * Math.cos(pitch + bend);
        const error = Math.hypot(x - forward * Math.sin(yaw), y - height, z - forward * Math.cos(yaw));
        assert.ok(error < 1e-6, "missed target by " + error);
      }
    }
  }
});

test("degenerate and out-of-range targets keep joint angles finite", () => {
  for (const target of [[0, 0, 0], [1e-10, 0, 0], [5, 0, -3]]) {
    assert.ok(Object.values(armAngles(...target)).every(Number.isFinite));
  }
});

test("interrupting a visit restores its signal and frees only its own reservation", () => {
  const start = html.indexOf("class AutonomousAgent");
  const Agent = runInNewContext(html.slice(start, html.indexOf("function lerpAngle")) + "\nAutonomousAgent");
  let resets = 0;
  const station = { reservedBy: "ruby", resetSignal() { resets++; } };
  const a = Object.assign(Object.create(Agent.prototype), {id: "ruby", targetStation: station});
  a.releaseStation();
  assert.equal(resets, 1);
  assert.equal(station.reservedBy, null);
  assert.equal(a.targetStation, null);
  a.targetStation = station;
  station.reservedBy = "diamond";
  a.releaseStation();
  assert.equal(resets, 1);
  assert.equal(station.reservedBy, "diamond");
});
