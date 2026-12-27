const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../living/strides.js");
require("../living/natural-gait.js");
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
  for(let i=0;i<Math.ceil(hz*.2);i++)m.step(1/hz,a,false);
  assert.ok(m.shift<-.02 && m.roll<0);
  a.relay={action:"pickup"};m.step(1/hz,a,false);
  assert.equal(Math.abs(m.shift)+Math.abs(m.roll)+Math.abs(m.twist),0);
  a.relay=null;a.state="idle";a.strideSpeed=0;
  for(let i=0;i<hz;i++)m.step(1/hz,a,false);
  assert.ok(Math.abs(m.side)>.1);
  m.step(1/hz,a,true);
  assert.equal(Math.abs(m.shift)+Math.abs(m.tilt),0);
});

const {resample}=require("../tools/prepare-locomotion.cjs");
function cycle(frames,offset){
  return Array.from({length:frames+1},(_,i)=>{
    const t=2*Math.PI*(i+offset)/frames;
    const values=Array(15).fill(0);
    values[0]=.031*Math.sin(t);
    values[10]=.25*Math.cos(t);
    values[14]=.5*Math.cos(t);
    return values;
  });
}
test("Game walk aligns both leading ankles across different take lengths and starts",()=>{
  for(const [n,start] of [[32,11],[24,7]]){
    const c=resample(cycle(n,start));
    assert.equal(c.length,14);
    assert.ok(c[0][8]>280&&c[0][24]<-280);
    assert.ok(c[10][0]>2300&&c[10][16]<-2300);
  }
  const stopped=cycle(32,0).map(r=>[...r.slice(0,14),0]);
  assert.throws(()=>resample(stopped),/alternating/);
  const broken=cycle(32,0);broken[4][0]=NaN;
  assert.throws(()=>resample(broken),/Invalid/);
});
test("Private movement blends out at pickup and in reduced motion",()=>{
  const walk=resample(cycle(32,11)),run=resample(cycle(24,7));
  assert.equal(DeskStride.install({walk,run:walk.slice(1)}),false);
  assert.equal(DeskStride.install({walk,run}),true);
  const a=actor(),s=DeskStride.bind("diamond");
  a.walkStyle="game";
  for(let i=0;i<60;i++)s.step(1/60,a,false);
  assert.ok(s.values[10]>.2);
  a.relay={action:"pickup"};s.step(.05,a,false);
  assert.ok(s.values.every(x=>x===0));
  a.relay=null;s.step(.05,a,true);
  assert.ok(s.values.every(x=>x===0));
});
