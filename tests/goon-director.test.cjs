const { test } = require("node:test");
const assert = require("node:assert/strict");
const Cam = require("../living/camera-director.js");
const Goon = require("../living/goon-director.js");

function makeAgent(id) {
  const makeMesh = (name) => ({ name, enabled: true, setEnabled(v) { this.enabled = !!v; } });
  return {
    id,
    look: "standard",
    root: { position: { x: 0, z: 0 }, rotation: { y: 0 } },
    operator: {
      meshes: [
        makeMesh("body_base"),
        makeMesh("cloth_layer_1_coat"),
        makeMesh("cloth_layer_2_top"),
        makeMesh("cloth_layer_3_lingerie")
      ]
    }
  };
}

test("stripLayer and exit restore all clothing layers idempotently", () => {
  const diamond = makeAgent("diamond");
  const dir = Goon.create({ agents: [diamond] });
  dir.enter();
  const r1 = dir.stripLayer("diamond", 1);
  assert.equal(r1.ok, true);
  assert.equal(diamond.operator.meshes[1].enabled, false);
  assert.equal(diamond.operator.meshes[0].enabled, true);

  dir.exit();
  assert.equal(dir.active, false);
  assert.equal(dir.heat, 0);
  assert.ok(diamond.operator.meshes.every((m) => m.enabled === true));
});

test("sendCommand coordinates wardrobe variant swaps, camera intents, and countdowns", () => {
  const diamond = makeAgent("diamond");
  const swaps = [];
  const cam = Cam.create({});
  const dir = Goon.create({
    agents: [diamond],
    cameraDirector: cam,
    swapWardrobe: (id, key) => swaps.push([id, key])
  });

  dir.registerVariants("diamond", {
    skimpy: "emma_marauder",
    lingerie: "emma_bikini",
    nude: "emma_nude_jiggle"
  });

  const res = dir.sendCommand("goon mode strip to nude from a low angle for 12 seconds", "diamond");
  assert.equal(res.handled, true);
  assert.equal(dir.active, true);
  assert.equal(dir.getStage("diamond"), "nude");
  assert.equal(cam.preset, "lowPower");
  assert.equal(dir.countdown.total, 12);
  assert.deepEqual(swaps.at(-1), ["diamond", "emma_nude_jiggle"]);

  dir.step(12.5, false);
  assert.equal(dir.countdown, null);

  dir.sendCommand("exit");
  assert.equal(dir.active, false);
  assert.deepEqual(swaps.at(-1), ["diamond", "standard"]);
});

test("connect rejects non-loopback remote WebSocket origins", () => {
  const dir = Goon.create({ agents: [] });
  assert.equal(dir.connect("wss://remote.example.com/director"), false);
  assert.equal(dir.wsStatus, "rejected");
});

test("live assets restore entry outfit and previously disabled layers",()=>{
  const agent=makeAgent("a"),mesh=agent.operator.meshes[2],calls=[];
  mesh.enabled=false;
  agent.operator={asset:agent.operator};
  const d=Goon.create({agents:[agent],swapWardrobe:(id,key)=>calls.push(key)});
  agent.look="evening";
  d.enter();
  d.stripLayer("a",2);
  d.registerVariants("a",{skimpy:"local"});
  d.setStage("a","skimpy");
  d.exit();d.exit();
  assert.equal(mesh.enabled,false);
  assert.deepEqual(calls,["local","evening"]);
});
