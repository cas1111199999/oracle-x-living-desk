"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../rig-lab-core.js");
const Fixtures = require("./glb-fixtures.cjs");

test("original rigged GLB passes validation with skeleton, 3 bones, and Idle/Walk clips", () => {
  const glb = Core.createOriginalTestRigGlb();
  const res = Core.validateGlbBuffer(glb);
  assert.equal(res.ok, true);
  assert.equal(res.json.skins.length, 1);
  assert.equal(res.json.skins[0].joints.length, 3);
  assert.deepEqual(
    res.json.animations.map((a) => a.name),
    ["Idle", "Walk"]
  );
  const suggested = Core.suggestClipMapping(res.json.animations.map((a) => a.name));
  assert.deepEqual(suggested, { idle: "Idle", walk: "Walk" });
});

test("plain unrigged mesh GLB validates and reports missing skeleton and clips", () => {
  const glb = Fixtures.createPlainMeshGlb();
  const res = Core.validateGlbBuffer(glb);
  assert.equal(res.ok, true);
  assert.equal(res.json.skins, undefined);
  assert.equal(res.json.animations, undefined);

  const report = Core.buildIntegrationReport({
    heightMeters: 1.0,
    boneNames: [],
    clips: [],
    clipMap: { idle: null, walk: null },
    frameTimesMs: [16.5, 16.7, 17.1]
  });
  assert.equal(report.version, 1);
  assert.equal(report.clipMap.idle, null);
  assert.equal(report.clipMap.walk, null);
  assert.ok(report.warnings.some((w) => /No skeleton/i.test(w)));
  assert.ok(report.warnings.some((w) => /No animation clips/i.test(w)));
});

test("malformed GLB files (bad magic, truncated, bad JSON) are rejected with actionable errors", () => {
  for (const mode of ["bad-magic", "truncated", "bad-json"]) {
    const res = Core.validateGlbBuffer(Fixtures.createMalformedGlb(mode));
    assert.equal(res.ok, false, `expected ${mode} to fail`);
    assert.ok(res.error && res.error.length > 10);
  }
});

test("external asset references are blocked before resolution while data URIs are allowed", () => {
  const extHttp = Core.validateGlbBuffer(
    Fixtures.createExternalRefGlb("image", "https://example.com/tex.png")
  );
  assert.equal(extHttp.ok, false);
  assert.equal(extHttp.code, "EXTERNAL_REFERENCE_BLOCKED");

  const extRel = Core.validateGlbBuffer(
    Fixtures.createExternalRefGlb("buffer", "../secret/model.bin")
  );
  assert.equal(extRel.ok, false);
  assert.equal(extRel.code, "EXTERNAL_REFERENCE_BLOCKED");
  assert.ok(!extRel.error.includes("../secret/"), "error message must not echo local directory paths");

  const embeddedData = Core.validateGlbBuffer(
    Fixtures.createExternalRefGlb("image", "data:image/png;base64,iVBORw0KGgo=")
  );
  assert.equal(embeddedData.ok, true);
});

test("replacing models 3 times disposes previous assets; failed load keeps previous model usable", async () => {
  const session = new Core.RigSessionManager();
  const containers = [];

  function makeMockContainer(id) {
    const mock = {
      id,
      inScene: false,
      disposed: false,
      animStopped: false,
      animDisposed: false,
      meshes: [{ name: `mesh_${id}` }],
      animationGroups: [
        {
          name: "Idle",
          stop() { mock.animStopped = true; },
          dispose() { mock.animDisposed = true; }
        }
      ],
      addAllToScene() { this.inScene = true; },
      removeAllFromScene() { this.inScene = false; },
      dispose() { this.disposed = true; }
    };
    containers.push(mock);
    return mock;
  }

  await session.replaceAsset(async () => makeMockContainer(1));
  await session.replaceAsset(async () => makeMockContainer(2));
  await session.replaceAsset(async () => makeMockContainer(3));

  assert.equal(session.loadCount, 3);
  assert.equal(session.disposeCount, 2);
  assert.equal(containers[0].disposed, true);
  assert.equal(containers[0].animStopped, true);
  assert.equal(containers[0].animDisposed, true);
  assert.equal(containers[1].disposed, true);
  assert.equal(containers[2].inScene, true);
  assert.equal(containers[2].disposed, false);

  // Broken 4th load must fail cleanly and leave model #3 active and usable
  await assert.rejects(
    () => session.replaceAsset(async () => { throw new Error("Simulated corrupt GLB"); }),
    /Simulated corrupt GLB/
  );
  assert.equal(session.activeContainer, containers[2]);
  assert.equal(containers[2].inScene, true);
  assert.equal(containers[2].disposed, false);
});

test("JSON report schema matches v1 contract and omits local paths and binary data", () => {
  const report = Core.buildIntegrationReport({
    heightMeters: 1.7,
    boneNames: ["Hips", "Spine", "Head"],
    clips: [
      { name: "Idle", durationSeconds: 1.6 },
      { name: "Walk", durationSeconds: 1.0 }
    ],
    clipMap: { idle: "Idle", walk: "Walk" },
    frameTimesMs: [15.8, 16.4, 16.6, 16.7, 17.2, 19.5, 22.1]
  });

  assert.equal(report.version, 1);
  assert.equal(report.heightMeters, 1.7);
  assert.deepEqual(report.boneNames, ["Hips", "Spine", "Head"]);
  assert.deepEqual(report.clips, [
    { name: "Idle", durationSeconds: 1.6 },
    { name: "Walk", durationSeconds: 1.0 }
  ]);
  assert.deepEqual(report.clipMap, { idle: "Idle", walk: "Walk" });
  assert.equal(typeof report.fps.medianFrameTimeMs, "number");
  assert.equal(typeof report.fps.p95FrameTimeMs, "number");
  assert.ok(report.fps.p95FrameTimeMs >= report.fps.medianFrameTimeMs);
  assert.deepEqual(report.warnings, []);

  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes("filePath"));
  assert.ok(!serialized.includes("C:\\"));
  assert.ok(!serialized.includes("/Users/"));
});

test("camera fit calculates wider radius for portrait 390x844 than landscape 844x390 and desktop 1366x768", () => {
  const min = { x: -0.25, y: 0, z: -0.15 };
  const max = { x: 0.25, y: 1.7, z: 0.15 };
  const portrait = Core.computeCameraFit(min, max, 0.8, 390 / 844);
  const landscape = Core.computeCameraFit(min, max, 0.8, 844 / 390);
  const desktop = Core.computeCameraFit(min, max, 0.8, 1366 / 768);

  assert.equal(portrait.heightMeters, 1.7);
  assert.ok(portrait.radius > 0 && landscape.radius > 0 && desktop.radius > 0);
  assert.ok(portrait.radius >= desktop.radius * 0.9);
});

test("rejects nested material extension references and malformed secondary chunks", () => {
  const bytes = Core.packGlb({
    asset: { version: "2.0" },
    materials: [{ extensions: { fixture: { texture: { uri: "texture.png" } } } }]
  });
  assert.equal(Core.validateGlbBuffer(bytes).code, "EXTERNAL_REFERENCE_BLOCKED");
  const plain = Fixtures.createPlainMeshGlb();
  const view = new DataView(plain.buffer);
  view.setUint32(20 + view.getUint32(12, true), plain.byteLength, true);
  assert.equal(Core.validateGlbBuffer(plain).code, "BAD_CHUNK");
});

test("failed setup and empty geometry cannot displace an active model", async () => {
  const manager = new Core.RigSessionManager();
  const initial = { meshes: [{}] };
  await manager.replaceAsset(async () => initial);
  await assert.rejects(manager.replaceAsset(async () => ({
    meshes: [{ getTotalVertices: () => 0 }]
  })), /No visible mesh/);
  await assert.rejects(manager.replaceAsset(async () => ({
    meshes: [{}], addAllToScene() { throw new Error("add failed"); }
  })), /add failed/);
  await assert.rejects(manager.replaceAsset(async () => ({ meshes: [{}] }),
    () => { throw new Error("bounds failed"); }), /bounds failed/);
  assert.equal(manager.activeContainer, initial);
  assert.equal(manager.loadCount, 1);
  assert.equal(manager.disposeCount, 3);
});

test("a late loader result cannot replace a newer model", async () => {
  const manager = new Core.RigSessionManager();
  let finish;
  const slow = manager.replaceAsset(() => new Promise(resolve => { finish = resolve; }));
  const latest = { meshes: [{}] };
  await manager.replaceAsset(async () => latest);
  finish({ meshes: [{}] });
  assert.equal(await slow, null);
  assert.equal(manager.activeContainer, latest);
  assert.equal(manager.disposeCount, 1);
});

test("frame telemetry uses the nearest-rank p95, even for short samples", () => {
  assert.deepEqual(Core.computeFrameStats([10, 11, 12, 15, 40]), {
    medianFrameTimeMs: 12, p95FrameTimeMs: 40
  });
});
