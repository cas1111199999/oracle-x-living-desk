// Run with node --test tests/routing.test.cjs. No renderer or network required.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

// Exercise the actual scheduler until it moves into a standalone module.
const html = readFileSync(join(__dirname, "..", "index.html"), "utf8");
const source = html.slice(html.indexOf("class AutonomousAgent"), html.indexOf("function lerpAngle"));
const Agent = runInNewContext(source + "\nAutonomousAgent", {
  BABYLON: { Vector3: { Distance: () => 1 } }
});

function fixture() {
  const station = id => ({ id, requestedBy: null, reservedBy: null, resetSignal() {} });
  const risk = station("risk");
  const market = station("market");
  const agent = id => Object.assign(Object.create(Agent.prototype), {
    id, root: {}, state: "idle", stateTimer: 0, recentStations: [],
    targetStation: null, pendingStation: null
  });
  return { risk, market, specialist: agent("emerald"), other: agent("diamond") };
}

test("busy station retains the alert and cannot be taken by another patrol", () => {
  const { risk, market, specialist, other } = fixture();
  other.decideNextTask([risk]);
  specialist.requestVisit(risk);
  specialist.decideNextTask([risk, market]);
  assert.equal(specialist.targetStation, null);
  assert.equal(specialist.pendingStation, risk);
  assert.equal(risk.reservedBy, other.id);
  other.releaseStation();
  other.state = "idle";
  other.stateTimer = 0;
  other.decideNextTask([risk]);
  assert.equal(risk.reservedBy, null);
  specialist.decideNextTask([risk, market]);
  assert.equal(specialist.targetStation, risk);
  assert.equal(risk.reservedBy, specialist.id);
  assert.equal(risk.requestedBy, null);
  assert.equal(specialist.pendingStation, null);
});

test("a new alert redirects a patrol and frees its previous destination", () => {
  const { risk, market, specialist } = fixture();
  specialist.decideNextTask([market]);
  specialist.requestVisit(risk);
  assert.equal(market.reservedBy, null);
  specialist.decideNextTask([risk, market]);
  assert.equal(specialist.targetStation, risk);
});

test("a burst creates one visit and leaves an active visit intact", () => {
  const { risk, specialist } = fixture();
  for (let i = 0; i < 100; ++i) specialist.requestVisit(risk);
  specialist.decideNextTask([risk]);
  assert.equal(specialist.targetStation, risk);
  for (const state of ["navigate", "orient", "reach"]) {
    specialist.state = state;
    specialist.requestVisit(risk);
    assert.equal(specialist.state, state);
    assert.equal(specialist.pendingStation, null);
    assert.equal(risk.reservedBy, specialist.id);
  }
});

test("finish a different interaction before taking an urgent visit", () => {
  const { risk, market, specialist } = fixture();
  specialist.decideNextTask([market]);
  specialist.state = "reach";
  specialist.requestVisit(risk);
  specialist.decideNextTask([market, risk]);
  assert.equal(specialist.targetStation, market);
  assert.equal(specialist.pendingStation, risk);
  specialist.releaseStation();
  specialist.state = "idle";
  specialist.stateTimer = 3;
  specialist.decideNextTask([market, risk]);
  assert.equal(specialist.targetStation, risk);
});
