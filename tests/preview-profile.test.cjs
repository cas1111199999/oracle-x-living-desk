const test=require("node:test");
const assert=require("node:assert/strict");
const {omitDormantBodyPoses}=require("../tools/preview-profile.cjs");
function rig(){
  return {nodes:[{}],meshes:[{extras:{targetNames:["body_arm_up_135_l_bs"],tag:1},
    weights:[0],primitives:[{indices:1,targets:[{POSITION:5}]},{indices:2,targets:[{POSITION:6}]}]}]};
}
test("preview drops only dormant body targets on every primitive",()=>{
  const g=rig();
  assert.equal(omitDormantBodyPoses(g),1);
  assert.deepEqual(g.meshes[0],{extras:{tag:1},primitives:[{indices:1},{indices:2}]});
  assert.equal(omitDormantBodyPoses(g),0);
});
for(const [key,edit] of Object.entries({
  face:g=>g.meshes[0].extras.targetNames[0]="jawOpen",
  active:g=>g.meshes[0].weights[0]=.1,
  node:g=>g.nodes[0].weights=[1],
  animation:g=>g.animations=[{}],
  inconsistent:g=>g.meshes[0].primitives[1].targets=[],
  unknown:g=>delete g.meshes[0].extras
}))test("preview preserves "+key+" rig",()=>{
  const g=rig();edit(g);
  const before=structuredClone(g);
  assert.equal(omitDormantBodyPoses(g),0);
  assert.deepEqual(g,before);
});
