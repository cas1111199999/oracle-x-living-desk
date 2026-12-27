const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const {capturePose, validateGlbBuffer} = require("../rig-lab/rig-lab-core.js");
const {matchesProfile, build} = require("../operator-rig.js");

const profile=require("./fixture-rig.cjs");

test("only drive matching live bind poses, including limb lengths and parents",()=>{
  assert.equal(matchesProfile(profile()),true);
  assert.equal(matchesProfile(validateGlbBuffer(build().buffer).json),false);
  for(const change of [
    g=>g.nodes[4].translation[1] += .1,
    g=>g.nodes[0].children.push(5),
    g=>g.nodes[2].rotation = [0,1,0,0],
    g=>g.nodes[15].scale = [2,2,2],
    g=>g.skins[0].joints.pop(),
    g=>g.nodes[3].name = "Head",
    g=>g.nodes[3] = null
  ]) {
    const rig = profile();
    change(rig);
    assert.equal(matchesProfile(rig),false);
  }
});

test("switching from a walk to an upper-body clip restores feet and morph weights",()=>{
  const foot = {position:{y:.151,clone(){return {y:this.y}},copyFrom(v){this.y=v.y}}};
  const face = {influence:.1};
  const restore = capturePose([{targetedAnimations:[
    {target:foot,animation:{targetProperty:"position"}},
    {target:face,animation:{targetProperty:"influence"}}
  ]}]);
  for (let i=0;i<2;i++) {
    foot.position.y=.24;
    face.influence=.9;
    restore();
    assert.equal(foot.position.y,.151);
    assert.equal(face.influence,.1);
  }
});

test("character palm hits both ports and the transfer path",()=>{
  const html = readFileSync(join(__dirname,"..","index.html"),"utf8");
  const solve = runInNewContext(html.slice(html.indexOf("const UPPER ="),html.indexOf("function transferSignal"))+"\narmAngles");
  for(let i=0;i<=100;i++) {
    const t=i/100,x=.175-.38*t,y=-.112-.03*t+.14*Math.sin(Math.PI*t),z=.476-.07*t;
    const {yaw,pitch,bend}=solve(x,y,z,.243,.328);
    const f=-.243*Math.sin(pitch)-.328*Math.sin(pitch+bend);
    assert.ok(Math.hypot(f*Math.sin(yaw)-x,-.243*Math.cos(pitch)-.328*Math.cos(pitch+bend)-y,f*Math.cos(yaw)-z)<1e-6);
  }
});
