const {test}=require("node:test");
const assert=require("node:assert/strict");
const {flight,Handoff}=require("../character-handoff.js");
test("arc starts and ends at palms",()=>{
  assert.deepEqual(flight([0,1,0],[2,1,0],0),[0,1,0]);
  assert.deepEqual(flight([0,1,0],[2,1,0],1),[2,1,0]);
  assert.deepEqual(flight([0,1,0],[2,1,0],.5,.5),[1,1.5,0]);
});
test("release requires readiness and catch requires contact",()=>{
  const h=new Handoff("a","b",{duration:1,inspectSeconds:1});
  assert.equal(h.release([0,1,0],[2,1,0],false),false);
  assert.equal(h.release([0,1,0],[2,1,0],true),true);
  assert.equal(h.update(.5,[2,1,0]).owner,null);
  assert.equal(h.update(.5,[2,1,0]).owner,"b");
  assert.equal(h.state,"inspect");
  assert.equal(h.update(1,[2,1,0]).state,"complete");
});
test("missed catch never grants ownership",()=>{
  const h=new Handoff("a","b",{duration:1});
  h.release([0,1,0],[2,1,0],true);
  assert.equal(h.update(1,[3,1,0]).state,"missed");
  assert.equal(h.owner,null);
});
test("cancellation prevents later catch",()=>{
  const h=new Handoff("a","b");
  h.release([0,1,0],[2,1,0],true);
  h.cancel();
  assert.equal(h.update(2,[2,1,0]).state,"cancelled");
});
