"use strict";

const Core = require("../rig-lab-core.js");

/**
 * Generates an original, self-contained plain unrigged triangle mesh GLB
 * (0 skeletons, 0 animations) for testing static-mesh handling.
 */
function createPlainMeshGlb() {
  const positions = new Float32Array([
    -0.5, 0.0, 0.0,
     0.5, 0.0, 0.0,
     0.0, 1.0, 0.0
  ]);
  const bin = new Uint8Array(positions.buffer);
  const gltf = {
    asset: { version: "2.0", generator: "Oracle-X Rig Lab Plain Mesh Fixture" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "PlainTriangle", mesh: 0 }],
    meshes: [
      {
        name: "PlainTriangleMesh",
        primitives: [{ attributes: { POSITION: 0 } }]
      }
    ],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.byteLength, target: 34962 }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [-0.5, 0.0, 0.0],
        max: [0.5, 1.0, 0.0]
      }
    ]
  };
  return Core.packGlb(gltf, bin);
}

/**
 * Generates a GLB whose metadata references an external texture URL or relative buffer file.
 */
function createExternalRefGlb(kind, uri) {
  const gltf = {
    asset: { version: "2.0", generator: "Oracle-X Rig Lab External Ref Fixture" },
    buffers: kind === "buffer" ? [{ byteLength: 16, uri }] : [{ byteLength: 0 }],
    images: kind === "image" ? [{ uri }] : []
  };
  return Core.packGlb(gltf, new Uint8Array(0));
}

/**
 * Generates malformed binary buffers for error-handling tests.
 */
function createMalformedGlb(mode) {
  if (mode === "bad-magic") {
    return new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  }
  if (mode === "truncated") {
    const valid = Core.createOriginalTestRigGlb();
    return valid.subarray(0, 64);
  }
  // Bad JSON chunk
  const badJson = new TextEncoder().encode("{not valid json!!");
  const pad = (4 - (badJson.byteLength % 4)) % 4;
  const chunkLen = badJson.byteLength + pad;
  const total = 20 + chunkLen;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, Core.GLB_MAGIC, true);
  view.setUint32(4, Core.GLB_VERSION, true);
  view.setUint32(8, total, true);
  view.setUint32(12, chunkLen, true);
  view.setUint32(16, Core.CHUNK_TYPE_JSON, true);
  out.set(badJson, 20);
  return out;
}

module.exports = {
  createPlainMeshGlb,
  createExternalRefGlb,
  createMalformedGlb
};
