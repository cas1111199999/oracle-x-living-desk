const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../living/strides.js");
require("../living/stride.js");
const actor=()=>({operator:{local:true},gait:{next:0},state:"navigate",strideSpeed:1,walkStyle:"strut"});
test("all three motion captures have finite cyclic tracks and alternating support",()=>{
  for(const curves of Object.values(DeskStrides)){
    assert.equal(curves.length,10);
    for(const row of curves){
      assert.equal(row.length,32);
      assert.ok(row.every(x=>Number.isInteger(x)&&Math.abs(x)<5000));
    }
    assert.ok(curves[0][8]>0 && curves[0][24]<0);
  }
});
for(const hz of [20,30,60])test("pelvis follows the support leg and yields to IK at "+hz+" Hz",()=>{
  const a=actor(),m=DeskStride.bind("ruby");
  a.gait.swing={foot:{side:-1},duration:.5,elapsed:.25};
  for(let i=0;i<hz;i++)m.step(1/hz,a,false);
  assert.ok(m.shift>.02 && m.roll>0);
  a.gait.swing.foot.side=1;
  m.step(1/hz,a,false);
  assert.ok(m.shift<-.02 && m.roll<0);
  a.relay={action:"pickup"};m.step(1/hz,a,false);
  assert.equal(Math.abs(m.shift)+Math.abs(m.roll)+Math.abs(m.twist),0);
  a.relay=null;a.state="idle";a.strideSpeed=0;
  for(let i=0;i<hz;i++)m.step(1/hz,a,false);
  assert.ok(Math.abs(m.side)>.1);
  m.step(1/hz,a,true);
  assert.equal(Math.abs(m.shift)+Math.abs(m.tilt),0);
});
