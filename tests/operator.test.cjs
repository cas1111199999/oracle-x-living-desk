const { test } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("../operator-rig.js");
const { validateGlbBuffer } = require("../rig-lab/rig-lab-core.js");

const bytes = build();
const { ok, json } = validateGlbBuffer(bytes.buffer);
const start = 28 + new DataView(bytes.buffer).getUint32(12,true);
function values(index) {
  const a = json.accessors[index], view = json.bufferViews[a.bufferView];
  const Type = a.componentType === 5123 ? Uint16Array : Float32Array;
  return new Type(bytes.buffer, start + view.byteOffset, view.byteLength / Type.BYTES_PER_ELEMENT);
}

test("operator skin is self-contained with correctly inverted rest transforms", () => {
  assert.equal(ok,true);
  const skin = json.skins[0], bind = values(skin.inverseBindMatrices);
  assert.equal(skin.joints.length,16);
  const world = [];
  for(const id of skin.joints) {
    const parent = json.nodes.findIndex(n => n.children?.includes(id));
    world[id] = json.nodes[id].translation.map((x,k)=>x+(world[parent]?.[k]||0));
    world[id].forEach((x,k)=>assert.ok(Math.abs(x+bind[id*16+12+k])<1e-6));
  }
  const primitives = json.meshes[0].primitives;
  const a = primitives[0].attributes;
  const count = json.accessors[a.POSITION].count;
  assert.ok(values(a.POSITION).every(Number.isFinite));
  assert.ok(values(a.NORMAL).every(Number.isFinite));
  assert.ok(values(a.JOINTS_0).every(id=>id<skin.joints.length));
  assert.ok(values(a.WEIGHTS_0).every((w,i)=>w===(i%4===0?1:0)));
  for(const p of primitives) assert.ok(values(p.indices).every(i=>i<count));
});

test("preview clips loop and the walk keeps the supporting sole at floor height", () => {
  assert.deepEqual(json.animations.map(a=>a.name),["Idle","Walk"]);
  for(const clip of json.animations) {
    const channels = {};
    for(const c of clip.channels) {
      const sample = clip.samplers[c.sampler], data = values(sample.output);
      const size = c.target.path==="rotation"?4:3;
      const times = values(sample.input);
      assert.equal(data.length, times.length*size);
      for(let i=0;i<size;i++) assert.ok(Math.abs(data[i]-data[data.length-size+i])<1e-6);
      channels[json.nodes[c.target.node].name] = data;
    }
    if(clip.name!=="Walk") continue;
    for(let i=0;i<channels.Hips.length/3;i++) {
      const soles = ["Left","Right"].map(side=>{
        const pitch = part => 2*Math.atan2(channels[side+part][4*i],channels[side+part][4*i+3]);
        const thigh=pitch("Thigh"), shin=thigh+pitch("Shin");
        assert.ok(Math.abs(shin+pitch("Foot"))<1e-6);
        return channels.Hips[3*i+1]-.434*(Math.cos(thigh)+Math.cos(shin))-.082;
      });
      assert.ok(Math.abs(Math.min(...soles))<1e-6);
    }
  }
});
