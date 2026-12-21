const test=require('node:test'),assert=require('node:assert/strict');
require('../living/presence.js');
const {irisAtlas}=require('../tools/iris.cjs');
const {eyes,spring}=globalThis.DeskPresence;
for(const hz of [20,30,60,120]){
  test('Anticipation, tracking, deferred blink and reset at '+hz+' Hz',()=>{
    const gaze=eyes('amethyst'),dt=1/hz;
    gaze.due=0;
    for(const phase of ['anticipate','flight','absorb','inspect']){
      for(let i=0;i<hz;i++){
        gaze.step(dt,.24,-.19,phase,3,false);
        assert.equal(gaze.close,0);
      }
      assert.ok(Math.abs(gaze.x-.24)<.009&&Math.abs(gaze.y+.19)<.006);
    }
    assert.ok(gaze.brow<0);
    let peak=0;
    for(let i=0;i<hz/2;i++){
      gaze.step(dt,0,0,'docked',0,false);
      peak=Math.max(peak,gaze.close);
    }
    assert.ok(peak>.98);assert.equal(gaze.close,0);
    gaze.step(dt,.25,.2,'flight',2,true);
    assert.deepEqual([gaze.x,gaze.y,gaze.close,gaze.brow],[0,0,0,0]);
  });
  test('Secondary motion keeps the same time response at '+hz+' Hz',()=>{
    const s=spring(11);
    let value;
    for(let i=0;i<hz/2;i++)value=s(.2,1/hz,false);
    assert.ok(Math.abs(value-.2*(1-6.5*Math.exp(-5.5)))<1e-10);
    assert.equal(s(.2,.1,true),0);
    assert.equal(s(0,.1,false),0);
  });
}
test('Large gaze shifts undershoot then correct without wandering away from the target',()=>{
  const g=eyes('ruby');
  g.step(.05,.28,.1,'inspect',0,false);
  assert.ok(g.x>0&&g.x<.20);
  for(let i=0;i<12;i++)g.step(.02,.28,.1,'inspect',0,false);
  assert.ok(g.x>.274&&g.x<=.28);
  let max=0;
  for(let i=0;i<250;i++){
    g.step(.02,.28,.1,'inspect',0,false);
    max=Math.max(max,Math.hypot(g.x-.28,g.y-.1));
  }
  assert.ok(max>.002&&max<.011);
});
test('Iris atlas preserves a dark pupil and adds an off-white outer region',()=>{
  const size=128,input=Buffer.alloc(size*size*3,0);
  const out=irisAtlas(input,size,.13);
  assert.equal(out[(size*64+64)*3],0);
  assert.ok(out[(size*64+90)*3]>200);
  assert.throws(()=>irisAtlas(input,size,0),/layout/);
  assert.throws(()=>irisAtlas(input.subarray(1),size,.13),/layout/);
});
