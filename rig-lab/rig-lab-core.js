(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RigLabCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const GLB_MAGIC = 0x46546c67; // "glTF"
  const GLB_VERSION = 2;
  const CHUNK_TYPE_JSON = 0x4e4f534a; // "JSON"
  const CHUNK_TYPE_BIN = 0x004e4942; // "BIN\0"

  function round3(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.round(value * 1000) / 1000;
  }

  function round2(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.round(value * 100) / 100;
  }

  function toUint8Array(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return null;
  }

  function isExternalUri(uri) {
    if (uri === undefined) return false;
    if (typeof uri !== "string") return true;
    const trimmed = uri.trim();
    if (!trimmed || uri !== trimmed) return true;
    // Only embedded data: URIs are allowed in self-contained local GLBs.
    return !/^data:/i.test(trimmed);
  }

  function describeBlockedUri(uri) {
    const trimmed = String(uri || "").trim();
    const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
    if (schemeMatch) {
      return `${schemeMatch[1].toLowerCase()}: reference`;
    }
    if (trimmed.startsWith("//")) {
      return "protocol-relative URL";
    }
    const base = trimmed.split(/[\\/]/).pop() || "external file";
    return `external file "${base}"`;
  }

  function collectExternalUris(json) {
    const blocked = [];

    if (Array.isArray(json.buffers)) {
      json.buffers.forEach((buf, idx) => {
        if (buf && isExternalUri(buf.uri)) {
          blocked.push({
            kind: "buffer",
            index: idx,
            detail: describeBlockedUri(buf.uri)
          });
        }
      });
    }

    if (Array.isArray(json.images)) {
      json.images.forEach((img, idx) => {
        if (img && isExternalUri(img.uri)) {
          blocked.push({
            kind: "image",
            index: idx,
            detail: describeBlockedUri(img.uri)
          });
        }
      });
    }

    // Extensions may live on materials, primitives and other nested objects.
    const nodes = [json];
    while (nodes.length) {
      const node = nodes.pop();
      for (const [key, value] of Object.entries(node)) {
        if (key === "uri" && isExternalUri(value) && blocked.length === 0) {
          blocked.push({ kind: "asset", detail: describeBlockedUri(value) });
        }
        if (value && typeof value === "object") nodes.push(value);
      }
    }

    return blocked;
  }

  /**
   * Validates a binary GLB buffer before passing it to Babylon.js.
   * Rejects malformed headers, truncated buffers, invalid JSON chunks,
   * and any external buffer/image/extension URI references.
   */
  function validateGlbBuffer(input) {
    const bytes = toUint8Array(input);
    if (!bytes || bytes.byteLength < 12) {
      return {
        ok: false,
        code: "INVALID_SIZE",
        error: "File is too small to be a valid GLB. Select a self-contained .glb file."
      };
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = view.getUint32(0, true);
    if (magic !== GLB_MAGIC) {
      return {
        ok: false,
        code: "INVALID_MAGIC",
        error: "Unsupported or malformed file (missing glTF binary header). Export as a binary .glb file."
      };
    }

    const version = view.getUint32(4, true);
    if (version !== GLB_VERSION) {
      return {
        ok: false,
        code: "UNSUPPORTED_VERSION",
        error: `Unsupported glTF version ${version}. Only glTF 2.0 (.glb) files are supported.`
      };
    }

    const declaredLength = view.getUint32(8, true);
    if (declaredLength < 20 || declaredLength !== bytes.byteLength) {
      return {
        ok: false,
        code: "TRUNCATED_FILE",
        error: `GLB file is truncated or corrupt (header declares ${declaredLength} bytes, file has ${bytes.byteLength} bytes).`
      };
    }

    const jsonChunkLength = view.getUint32(12, true);
    const jsonChunkType = view.getUint32(16, true);
    if (jsonChunkType !== CHUNK_TYPE_JSON) {
      return {
        ok: false,
        code: "MISSING_JSON_CHUNK",
        error: "GLB is missing its required JSON chunk."
      };
    }

    if (jsonChunkLength % 4 || 20 + jsonChunkLength > declaredLength) {
      return {
        ok: false,
        code: "TRUNCATED_JSON_CHUNK",
        error: "GLB JSON chunk extends past the end of the file."
      };
    }

    for (let offset = 20 + jsonChunkLength; offset < declaredLength;) {
      const length = offset + 8 <= declaredLength ? view.getUint32(offset, true) : -1;
      if (length < 0 || length % 4 || offset + 8 + length > declaredLength) {
        return { ok: false, code: "BAD_CHUNK", error: "Invalid GLB binary chunk length. Re-export the file." };
      }
      offset += 8 + length;
    }
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const jsonSlice = bytes.subarray(20, 20 + jsonChunkLength);
    let json;
    try {
      json = JSON.parse(decoder.decode(jsonSlice));
    } catch (_err) {
      return {
        ok: false,
        code: "MALFORMED_JSON",
        error: "GLB metadata JSON is malformed and could not be parsed."
      };
    }

    if (!json || typeof json !== "object" || Array.isArray(json) || json.asset?.version !== "2.0") {
      return {
        ok: false,
        code: "MALFORMED_JSON",
        error: "A glTF 2.0 asset description is required."
      };
    }

    const blocked = collectExternalUris(json);
    if (blocked.length > 0) {
      const first = blocked[0];
      return {
        ok: false,
        code: "EXTERNAL_REFERENCE_BLOCKED",
        blocked,
        error: `Blocked external ${first.kind} reference (${first.detail}). Re-export as a self-contained .glb with all buffers and textures embedded.`
      };
    }

    return {
      ok: true,
      json,
      byteLength: declaredLength
    };
  }

  /**
   * Computes median and p95 frame time in milliseconds from a rolling window.
   */
  function computeFrameStats(frameTimesMs) {
    if (!Array.isArray(frameTimesMs) || frameTimesMs.length === 0) {
      return { medianFrameTimeMs: null, p95FrameTimeMs: null };
    }
    const valid = frameTimesMs.filter((n) => typeof n === "number" && Number.isFinite(n) && n > 0);
    if (valid.length === 0) {
      return { medianFrameTimeMs: null, p95FrameTimeMs: null };
    }
    const sorted = valid.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 1
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
    const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    const p95 = sorted[p95Index];

    return {
      medianFrameTimeMs: round2(median),
      p95FrameTimeMs: round2(p95)
    };
  }

  /**
   * Computes camera target and radius to fit a world-space bounding box
   * across portrait, landscape, and desktop viewports.
   */
  function computeCameraFit(minVec, maxVec, fovRadians, aspect) {
    const safeFov = typeof fovRadians === "number" && fovRadians > 0.1 ? fovRadians : 0.8;
    const safeAspect = typeof aspect === "number" && aspect > 0.1 ? aspect : 1;

    const sizeX = Math.max(0.01, maxVec.x - minVec.x);
    const sizeY = Math.max(0.01, maxVec.y - minVec.y);
    const sizeZ = Math.max(0.01, maxVec.z - minVec.z);

    const center = {
      x: (minVec.x + maxVec.x) / 2,
      y: (minVec.y + maxVec.y) / 2,
      z: (minVec.z + maxVec.z) / 2
    };

    const halfHeight = sizeY / 2;
    const halfWidth = Math.hypot(sizeX, sizeZ) / 2;
    const halfV = Math.tan(safeFov / 2);
    const halfH = halfV * safeAspect;

    const distForHeight = halfHeight / halfV;
    const distForWidth = halfWidth / halfH;
    const radius = Math.max(distForHeight, distForWidth) * 1.45 + Math.max(sizeX, sizeZ) * 0.35;

    return {
      center,
      heightMeters: round3(sizeY),
      radius: round3(Math.max(1.2, radius)),
      lowerRadiusLimit: round3(Math.max(0.35, radius * 0.25)),
      upperRadiusLimit: round3(Math.max(10, radius * 4.5))
    };
  }

  /**
   * Suggests initial idle/walk clip names by case-insensitive keyword match.
   * Users can override these manually in the UI.
   */
  function suggestClipMapping(clipNames) {
    const names = Array.isArray(clipNames) ? clipNames : [];
    const idle = names.find((n) => /idle|stand|breath/i.test(n)) || null;
    const walk = names.find((n) => /walk|locomot|stride|run/i.test(n) && n !== idle) || null;
    return { idle, walk };
  }

  /**
   * Builds the sanitized v1 JSON integration report.
   * Never includes local file paths or binary data.
   */
  function buildIntegrationReport(params) {
    const boneNames = Array.isArray(params.boneNames)
      ? params.boneNames.map((b) => String(b))
      : [];

    const clips = Array.isArray(params.clips)
      ? params.clips.map((c) => ({
          name: String(c.name),
          durationSeconds: round3(Math.max(0, Number(c.durationSeconds) || 0))
        }))
      : [];

    const validClipSet = new Set(clips.map((c) => c.name));
    const rawMap = params.clipMap || {};
    const clipMap = {
      idle: rawMap.idle && validClipSet.has(rawMap.idle) ? rawMap.idle : null,
      walk: rawMap.walk && validClipSet.has(rawMap.walk) ? rawMap.walk : null
    };

    const heightMeters = round3(params.heightMeters);
    const fps = params.fpsStats || computeFrameStats(params.frameTimesMs || []);

    const warnings = [];
    if (Array.isArray(params.extraWarnings)) {
      params.extraWarnings.forEach((w) => {
        if (typeof w === "string" && w.trim()) warnings.push(w.trim());
      });
    }
    if (boneNames.length === 0) {
      warnings.push("No skeleton or bones detected; character cannot play skeletal animations.");
    }
    if (clips.length === 0) {
      warnings.push("No animation clips detected in GLB.");
    }
    if (!clipMap.idle) {
      warnings.push("Idle clip is missing or unmapped.");
    }
    if (!clipMap.walk) {
      warnings.push("Walk clip is missing or unmapped.");
    }
    if (heightMeters !== null && (heightMeters < 0.2 || heightMeters > 5.0)) {
      warnings.push(
        `Model height is ${heightMeters}m; verify meter scale before integrating into Living Desk.`
      );
    }

    return {
      version: 1,
      heightMeters,
      boneNames,
      clips,
      clipMap,
      fps: {
        medianFrameTimeMs: fps.medianFrameTimeMs,
        p95FrameTimeMs: fps.p95FrameTimeMs
      },
      warnings
    };
  }

  /**
   * Manages single-scene / single-render-loop asset replacement and disposal.
   * Ensures a failed load leaves the previous model intact and usable.
   */
  class RigSessionManager {
    constructor() {
      this.activeContainer = null;
      this.generation = 0;
      this.loadCount = 0;
      this.disposeCount = 0;
    }

    disposeContainer(container) {
      if (!container) return;
      if (Array.isArray(container.animationGroups)) {
        container.animationGroups.forEach((group) => {
          try {
            if (typeof group.stop === "function") group.stop();
            if (typeof group.dispose === "function") group.dispose();
          } catch (_e) {
            // Ignore disposal errors on already-disposed groups
          }
        });
      }
      if (typeof container.removeAllFromScene === "function") {
        container.removeAllFromScene();
      }
      if (typeof container.dispose === "function") {
        container.dispose();
      }
      this.disposeCount += 1;
    }

    async replaceAsset(loadFn, prepare = () => {}) {
      const ticket = ++this.generation;
      const candidate = await loadFn();
      if (ticket !== this.generation) {
        this.disposeContainer(candidate);
        return null;
      }
      try {
        if (!candidate?.meshes?.some(m => m && m.isVisible !== false &&
          (typeof m.getTotalVertices !== "function" || m.getTotalVertices() > 0))) {
          throw new Error("No visible mesh geometry found");
        }
        candidate.addAllToScene?.();
        prepare(candidate);
      } catch (error) {
        this.disposeContainer(candidate);
        throw error;
      }
      const previous = this.activeContainer;
      this.activeContainer = candidate;
      this.loadCount += 1;
      if (previous) this.disposeContainer(previous);
      return candidate;
    }
  }

  /**
   * Builds a binary GLB Uint8Array from a glTF JSON object and optional binary chunk.
   */
  function packGlb(gltfJson, binUint8) {
    const encoder = new TextEncoder();
    const rawJsonBytes = encoder.encode(JSON.stringify(gltfJson));
    const jsonPad = (4 - (rawJsonBytes.byteLength % 4)) % 4;
    const jsonChunkLen = rawJsonBytes.byteLength + jsonPad;

    const hasBin = binUint8 && binUint8.byteLength > 0;
    const binPad = hasBin ? (4 - (binUint8.byteLength % 4)) % 4 : 0;
    const binChunkLen = hasBin ? binUint8.byteLength + binPad : 0;

    const totalLength = 12 + 8 + jsonChunkLen + (hasBin ? 8 + binChunkLen : 0);
    const out = new Uint8Array(totalLength);
    const view = new DataView(out.buffer);

    // GLB header
    view.setUint32(0, GLB_MAGIC, true);
    view.setUint32(4, GLB_VERSION, true);
    view.setUint32(8, totalLength, true);

    // JSON chunk
    view.setUint32(12, jsonChunkLen, true);
    view.setUint32(16, CHUNK_TYPE_JSON, true);
    out.set(rawJsonBytes, 20);
    for (let i = 0; i < jsonPad; i++) {
      out[20 + rawJsonBytes.byteLength + i] = 0x20; // space
    }

    // BIN chunk
    if (hasBin) {
      const binHeaderOffset = 20 + jsonChunkLen;
      view.setUint32(binHeaderOffset, binChunkLen, true);
      view.setUint32(binHeaderOffset + 4, CHUNK_TYPE_BIN, true);
      out.set(binUint8, binHeaderOffset + 8);
    }

    return out;
  }

  function appendBoxGeometry(arrays, minX, maxX, minY, maxY, minZ, maxZ, jointIndex) {
    const faces = [
      // +Z front
      { n: [0, 0, 1], v: [[minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]] },
      // -Z back
      { n: [0, 0, -1], v: [[maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ]] },
      // +X right
      { n: [1, 0, 0], v: [[maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ]] },
      // -X left
      { n: [-1, 0, 0], v: [[minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ]] },
      // +Y top
      { n: [0, 1, 0], v: [[minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [minX, maxY, minZ]] },
      // -Y bottom
      { n: [0, -1, 0], v: [[minX, minY, minZ], [maxX, minY, minZ], [maxX, minY, maxZ], [minX, minY, maxZ]] }
    ];

    for (const face of faces) {
      const baseIndex = arrays.positions.length / 3;
      for (const vert of face.v) {
        arrays.positions.push(vert[0], vert[1], vert[2]);
        arrays.normals.push(face.n[0], face.n[1], face.n[2]);
        arrays.joints.push(jointIndex, 0, 0, 0);
        arrays.weights.push(1, 0, 0, 0);
      }
      arrays.indices.push(
        baseIndex, baseIndex + 1, baseIndex + 2,
        baseIndex, baseIndex + 2, baseIndex + 3
      );
    }
  }

  function normQuat(x, y, z, w) {
    const len = Math.hypot(x, y, z, w) || 1;
    return [x / len, y / len, z / len, w / len];
  }

  /**
   * Generates a 100% original, self-contained 1.70m rigged GLB (3 bones: Hips, Spine, Head)
   * with two animation clips: "Idle" (1.6s) and "Walk" (1.0s).
   * Useful for both automated tests and 1-tap phone verification.
   */
  function createOriginalTestRigGlb() {
    const geom = { positions: [], normals: [], joints: [], weights: [], indices: [] };
    // Pelvis/Legs block (0.00 -> 0.85m), Torso block (0.85 -> 1.40m), Head block (1.40 -> 1.70m)
    appendBoxGeometry(geom, -0.18, 0.18, 0.0, 0.85, -0.11, 0.11, 0);
    appendBoxGeometry(geom, -0.22, 0.22, 0.85, 1.4, -0.13, 0.13, 1);
    appendBoxGeometry(geom, -0.13, 0.13, 1.4, 1.7, -0.13, 0.13, 2);

    const posArr = new Float32Array(geom.positions);
    const normArr = new Float32Array(geom.normals);
    const jointsArr = new Uint16Array(geom.joints);
    const weightsArr = new Float32Array(geom.weights);
    const idxArr = new Uint16Array(geom.indices);

    // Inverse bind matrices (column-major) for Hips(0,0.85,0), Spine(0,1.30,0), Head(0,1.55,0)
    const ibmArr = new Float32Array([
      1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, -0.85, 0, 1,
      1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, -1.30, 0, 1,
      1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, -1.55, 0, 1
    ]);

    // Idle animation (1.6s)
    const idleTimes = new Float32Array([0.0, 0.8, 1.6]);
    const idleHipsTrans = new Float32Array([
      0, 0.85, 0,
      0, 0.88, 0,
      0, 0.85, 0
    ]);
    const idleSpineRot = new Float32Array([
      ...normQuat(0, 0, 0, 1),
      ...normQuat(0.035, 0, 0, 1),
      ...normQuat(0, 0, 0, 1)
    ]);

    // Walk animation (1.0s)
    const walkTimes = new Float32Array([0.0, 0.25, 0.5, 0.75, 1.0]);
    const walkHipsTrans = new Float32Array([
      0, 0.85, 0,
      0, 0.91, 0,
      0, 0.85, 0,
      0, 0.91, 0,
      0, 0.85, 0
    ]);
    const walkSpineRot = new Float32Array([
      ...normQuat(0, 0, 0, 1),
      ...normQuat(0, 0.14, 0, 1),
      ...normQuat(0, 0, 0, 1),
      ...normQuat(0, -0.14, 0, 1),
      ...normQuat(0, 0, 0, 1)
    ]);
    const walkHeadRot = new Float32Array([
      ...normQuat(0, 0, 0, 1),
      ...normQuat(0, -0.1, 0, 1),
      ...normQuat(0, 0, 0, 1),
      ...normQuat(0, 0.1, 0, 1),
      ...normQuat(0, 0, 0, 1)
    ]);

    const chunks = [];
    const bufferViews = [];
    let offset = 0;

    function addView(typedArray, target) {
      const pad = (4 - (offset % 4)) % 4;
      if (pad > 0) {
        chunks.push(new Uint8Array(pad));
        offset += pad;
      }
      const bytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
      const viewIndex = bufferViews.length;
      const bv = { buffer: 0, byteOffset: offset, byteLength: bytes.byteLength };
      if (target) bv.target = target;
      bufferViews.push(bv);
      chunks.push(bytes);
      offset += bytes.byteLength;
      return viewIndex;
    }

    const bvPos = addView(posArr, 34962);
    const bvNorm = addView(normArr, 34962);
    const bvJoints = addView(jointsArr, 34962);
    const bvWeights = addView(weightsArr, 34962);
    const bvIdx = addView(idxArr, 34963);
    const bvIbm = addView(ibmArr);
    const bvIdleT = addView(idleTimes);
    const bvIdleHips = addView(idleHipsTrans);
    const bvIdleSpine = addView(idleSpineRot);
    const bvWalkT = addView(walkTimes);
    const bvWalkHips = addView(walkHipsTrans);
    const bvWalkSpine = addView(walkSpineRot);
    const bvWalkHead = addView(walkHeadRot);

    const bin = new Uint8Array(offset);
    let cursor = 0;
    for (const c of chunks) {
      bin.set(c, cursor);
      cursor += c.byteLength;
    }

    const vertexCount = posArr.length / 3;
    const gltf = {
      asset: { version: "2.0", generator: "Oracle-X Rig Lab Original Test Rig" },
      scene: 0,
      scenes: [{ name: "RigLabTestScene", nodes: [0, 1] }],
      nodes: [
        { name: "TestRigMesh", mesh: 0, skin: 0 },
        { name: "Hips", translation: [0, 0.85, 0], children: [2] },
        { name: "Spine", translation: [0, 0.45, 0], children: [3] },
        { name: "Head", translation: [0, 0.25, 0] }
      ],
      skins: [{ name: "TestRigSkeleton", inverseBindMatrices: 5, joints: [1, 2, 3] }],
      materials: [
        {
          name: "TestRigMat",
          pbrMetallicRoughness: {
            baseColorFactor: [0.22, 0.74, 0.97, 1.0],
            metallicFactor: 0.15,
            roughnessFactor: 0.55
          }
        }
      ],
      meshes: [
        {
          name: "TestRigBody",
          primitives: [
            {
              attributes: {
                POSITION: 0,
                NORMAL: 1,
                JOINTS_0: 2,
                WEIGHTS_0: 3
              },
              indices: 4,
              material: 0
            }
          ]
        }
      ],
      buffers: [{ byteLength: bin.byteLength }],
      bufferViews,
      accessors: [
        { bufferView: bvPos, componentType: 5126, count: vertexCount, type: "VEC3", min: [-0.22, 0.0, -0.13], max: [0.22, 1.7, 0.13] },
        { bufferView: bvNorm, componentType: 5126, count: vertexCount, type: "VEC3" },
        { bufferView: bvJoints, componentType: 5123, count: vertexCount, type: "VEC4" },
        { bufferView: bvWeights, componentType: 5126, count: vertexCount, type: "VEC4" },
        { bufferView: bvIdx, componentType: 5123, count: idxArr.length, type: "SCALAR" },
        { bufferView: bvIbm, componentType: 5126, count: 3, type: "MAT4" },
        { bufferView: bvIdleT, componentType: 5126, count: 3, type: "SCALAR", min: [0.0], max: [1.6] },
        { bufferView: bvIdleHips, componentType: 5126, count: 3, type: "VEC3" },
        { bufferView: bvIdleSpine, componentType: 5126, count: 3, type: "VEC4" },
        { bufferView: bvWalkT, componentType: 5126, count: 5, type: "SCALAR", min: [0.0], max: [1.0] },
        { bufferView: bvWalkHips, componentType: 5126, count: 5, type: "VEC3" },
        { bufferView: bvWalkSpine, componentType: 5126, count: 5, type: "VEC4" },
        { bufferView: bvWalkHead, componentType: 5126, count: 5, type: "VEC4" }
      ],
      animations: [
        {
          name: "Idle",
          samplers: [
            { input: 6, interpolation: "LINEAR", output: 7 },
            { input: 6, interpolation: "LINEAR", output: 8 }
          ],
          channels: [
            { sampler: 0, target: { node: 1, path: "translation" } },
            { sampler: 1, target: { node: 2, path: "rotation" } }
          ]
        },
        {
          name: "Walk",
          samplers: [
            { input: 9, interpolation: "LINEAR", output: 10 },
            { input: 9, interpolation: "LINEAR", output: 11 },
            { input: 9, interpolation: "LINEAR", output: 12 }
          ],
          channels: [
            { sampler: 0, target: { node: 1, path: "translation" } },
            { sampler: 1, target: { node: 2, path: "rotation" } },
            { sampler: 2, target: { node: 3, path: "rotation" } }
          ]
        }
      ]
    };

    return packGlb(gltf, bin);
  }

  // Some clips animate only the upper body. Restore all keyed properties
  // before starting a different clip, including joints absent from that clip.
  function capturePose(groups) {
    const saved = [];
    const seen = new Map();
    for (const group of groups) {
      for (const {target,animation} of group.targetedAnimations || []) {
        const key = animation.targetProperty;
        if (!["position","rotation","rotationQuaternion","scaling","influence"].includes(key)) continue;
        if (!seen.has(target)) seen.set(target,new Set());
        if (seen.get(target).has(key)) continue;
        seen.get(target).add(key);
        const value = target[key];
        if (typeof value === "number") saved.push(() => { target[key] = value; });
        else if (value?.clone) {
          const initial = value.clone();
          saved.push(() => { target[key].copyFrom(initial); });
        }
      }
    }
    return () => saved.forEach(restore => restore());
  }

  return {
    capturePose,
    GLB_MAGIC,
    GLB_VERSION,
    CHUNK_TYPE_JSON,
    CHUNK_TYPE_BIN,
    validateGlbBuffer,
    computeFrameStats,
    computeCameraFit,
    suggestClipMapping,
    buildIntegrationReport,
    RigSessionManager,
    packGlb,
    createOriginalTestRigGlb
  };
});
