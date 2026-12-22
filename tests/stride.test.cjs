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

const {residual,envelope}=require("../tools/prepare-locomotion.cjs");
const track=v=>Array.from({length:32},(_,i)=>Math.round(v*Math.sin(i*Math.PI/31)));
function gameBundle(){
  const blank=()=>Array.from({length:14},()=>track(0));
  const make=n=>{
    const tracks=blank();tracks[4]=track(n);
    return {seconds:1,tracks};
  };
  return {walk:blank(),run:blank(),
    clearance:{walk:[track(1000),track(1700)],run:[track(4400),track(4700)]},
    transitions:{stop:make(-1100),left:make(3300),right:make(-3300)}};
}

test("one-shot compiler removes net travel without looping the last sample",()=>{
  const rows=Array.from({length:33},(_,i)=>Array(15).fill(.03*i));
  rows[16][2]+=.35;
  const out=residual(rows);
  assert.ok(out[2][15]>1500);
  assert.ok(out.every(a=>a.length===32&&a[0]===0&&a[31]===0));
  assert.ok(out[4].every(v=>v===0));
  assert.throws(()=>residual(rows.slice(0,4)));
  rows[4][0]=NaN;
  assert.throws(()=>residual(rows));
});
test("ankle excursion is invariant to clip start, including a peak across the seam",()=>{
  const a=[.25,.23,.16,.12,.12,.12,.14,.19];
  const x=envelope([...a,a[0]]);
  assert.equal(x[0]+x[31],0);
  assert.ok(Math.max(...x)>1200);
  for(let i=0;i<a.length;i++){
    a.push(a.shift());
    assert.deepEqual(envelope([...a,a[0]]),x);
  }
  assert.throws(()=>envelope(Array(10).fill(.1)));
});
test("malformed optional tracks cannot replace a loaded motion pack",()=>{
  assert.ok(DeskStride.install(gameBundle()));
  for(const breakIt of [c=>c.transitions.stop.seconds=Infinity,c=>c.transitions.right.tracks[1][31]=50,
    c=>c.clearance.run[0][4]=-1,c=>c.clearance.walk.pop(),c=>delete c.transitions.left]){
    const c=gameBundle();breakIt(c);assert.equal(DeskStride.install(c),false);
  }
  const at=(side,speed,t)=>DeskStride.rollFoot({side,yaw:0,z:0,x:0},{depth:.104,reach:.118},t,1,speed,1);
  assert.ok(at(-1,2.3,.5)>at(-1,1,.5)+.08);
  assert.ok(at(1,1,.5)>at(-1,1,.5));
  // At touchdown the heel is planted while the ankle is still pitched.
  const heel=at(1,2.3,1)+.151*(1-Math.cos(-.14))+.07*Math.sin(-.14);
  assert.ok(Math.abs(heel)<1e-8);
});
for(const hz of [20,30,60,120])test("stop and signed pivots yield to contact and reduced motion at "+hz+" Hz",()=>{
  DeskStride.install(gameBundle());
  for(const sign of [1,-1]){
    const a={...actor(),walkStyle:"game",root:{rotation:{y:sign*(Math.PI-.01)}}};
    const m=DeskStride.bind("ruby"),step=()=>m.step(1/hz,a,false);
    for(let i=0;i<hz;i++)step();
    a.strideSpeed=0;step();
    assert.equal(m.accent,"stop");
    for(let i=0;i<hz/2;i++)step();
    assert.ok(m.chestYaw<-.03);
    for(let i=0;i<hz;i++)step();
    assert.equal(m.accent,"");
    a.root.rotation.y=sign*(-Math.PI+.01);step();
    assert.equal(m.accent,"");
    for(let i=0;i<hz/2;i++){a.root.rotation.y+=sign*Math.PI/hz;step();}
    assert.equal(m.accent,sign===1?"left":"right");
    assert.ok(m.chestYaw*sign>.08);
    if(sign===1){a.relay={action:"pickup"};step();}
    else m.step(1/hz,a,true);
    assert.equal(m.accent,"");
    assert.ok(m.values.every(x=>x===0));
    a.relay=null;step();assert.equal(m.accent,"");
  }
});
