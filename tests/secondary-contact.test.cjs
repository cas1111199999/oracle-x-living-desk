const test=require("node:test"),assert=require("node:assert/strict");
const {closest,project}=require("../living/secondary-contact.js");
const point=(x,y,z)=>({x,y,z});
test("Capsule closest point respects both endpoints and zero-length axes",()=>{
  const a=point(1,0,0),b=point(1,2,0),out={};
  assert.deepEqual(closest(point(0,-2,3),a,b,out),a);
  assert.deepEqual(closest(point(1,1,3),a,b,out),point(1,1,0));
  assert.deepEqual(closest(point(0,3,3),a,b,out),b);
  assert.deepEqual(closest(point(0,0,0),a,a,out),a);
});
for(const hz of [20,30,60,120]){
  test("Moving capsule preserves length and clearance at "+hz+" Hz",()=>{
    let count=0;
    for(let i=0;i<=hz;i++){
      const a=i/hz*Math.PI*2,center=point(.12*Math.cos(a),.12*Math.sin(a),0),dir=point(1,0,0);
      if(project(dir,.1,center,.04))count++;
      assert.ok(Math.abs(Math.hypot(dir.x,dir.y,dir.z)-1)<1e-7);
      assert.ok(Math.hypot(.1*dir.x-center.x,.1*dir.y-center.y,.1*dir.z-center.z)>=.04-1e-7);
    }
    assert.ok(count>1&&count<hz);
  });
}
test("Degenerate input and unaffected links preserve their direction",()=>{
  const dir=point(0,1,0);
  assert.equal(project(dir,.1,point(0,0,0),.04),false);
  assert.equal(project(dir,.1,point(0,-.1,0),.04),false);
  assert.deepEqual(dir,point(0,1,0));
});
