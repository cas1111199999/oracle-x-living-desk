const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const html = readFileSync(join(__dirname, "..", "index.html"), "utf8");
const planner = html.slice(html.indexOf("const HIP ="), html.indexOf("function buildLeg("));
const angle = html.slice(html.indexOf("function lerpAngle"), html.indexOf("const agents = ["));
const { FootPlanner, ANKLE, HIP, angleDelta } = runInNewContext(
  planner + angle + "\n({FootPlanner, ANKLE, HIP, angleDelta})", {DeskNaturalGait:require("../living/natural-gait.js")}
);

for (const hz of [20, 30, 60]) {
  test("one foot supports the body through braking, walking and turning at " + hz + " Hz", () => {
    const pos = { x: 0, z: 0 };
    const gait = new FootPlanner(pos, 0);
    let steps = 0, plantedRoll=false;
    let yaw = 0;
    for (let i = 0; i < 8 * hz; i++) {
      const t = i / hz;
      const moving = t < 3 || (t >= 4 && t < 6);
      const timeToStop = t < 3 ? 3 - t : 6 - t;
      const speed = moving ? Math.min(1.85, timeToStop * 4) : 0;
      yaw = Math.PI * Math.min(1, Math.max(0, t - 3));
      const vx = speed * Math.sin(yaw), vz = speed * Math.cos(yaw);
      const before = gait.feet.map(f => ({ ...f }));
      pos.x += vx / hz;
      pos.z += vz / hz;
      const ceiling = gait.update(1 / hz, pos, yaw, vx, vz, Math.max(0, timeToStop * speed));
      assert.ok(ceiling > 0.78);
      assert.ok(gait.feet.some(f => f.y === ANKLE));
      for (const [index, foot] of gait.feet.entries()) {
        const prev = before[index];
        assert.ok(foot.y >= ANKLE && foot.y <= ANKLE + 0.106);
        assert.ok(Math.abs(foot.pitch)<=.31 && Math.abs(foot.ball)<=.34);
        if(foot.y===ANKLE && foot.pitch>0 && foot.ball<0) plantedRoll=true;
        if (prev.y > ANKLE && foot.y === ANKLE) steps++;
        if (prev.y === ANKLE && foot.y === ANKLE) {
          assert.equal(foot.x, prev.x);
          assert.equal(foot.z, prev.z);
          assert.equal(foot.yaw, prev.yaw);
        }
      }
    }
    assert.ok(plantedRoll);
    assert.ok(steps >= 12);
    assert.equal(gait.swing, null);
    for (const foot of gait.feet) {
      assert.ok(Math.hypot(foot.x - pos.x + foot.side * HIP, foot.z - pos.z) < 0.043);
      assert.ok(Math.abs(angleDelta(foot.yaw, yaw)) < 0.25);
    }
  });
}

test("crossing the angle boundary uses the short turn", () => {
  assert.ok(Math.abs(angleDelta(Math.PI - 0.03, -Math.PI + 0.02) - 0.05) < 1e-8);
});
