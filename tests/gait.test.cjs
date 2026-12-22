const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

require("../living/stride.js");
const html = readFileSync(join(__dirname, "..", "index.html"), "utf8");
const planner = html.slice(html.indexOf("const HIP ="), html.indexOf("function buildLeg("));
const angle = html.slice(html.indexOf("function lerpAngle"), html.indexOf("const agents = ["));
const { FootPlanner, ANKLE, HIP, angleDelta } = runInNewContext(
  planner + angle + "\n({FootPlanner, ANKLE, HIP, angleDelta})", {DeskStride,DeskNaturalGait}
);

for (const hz of [20, 30, 60]) {
  test("one foot supports the body through braking, walking and turning at " + hz + " Hz", () => {
    const pos = { x: 0, z: 0 };
    const gait = new FootPlanner(pos, 0);
    let steps = 0;
    let yaw = 0;
    for (let i = 0; i < 8 * hz; i++) {
      const t = i / hz;
      const moving = t < 3 || (t >= 4 && t < 6);
      const timeToStop = t < 3 ? 3 - t : 6 - t;
      const speed = moving ? Math.min(1.85, timeToStop * 4) : 0;
      yaw = Math.PI * Math.min(1, Math.max(0, t - 3));
      const vx = speed * Math.sin(yaw), vz = speed * Math.cos(yaw);
      const before = gait.feet.map(f => ({ ...f }));
      pos.x += vx / hz;
      pos.z += vz / hz;
      const ceiling = gait.update(1 / hz, pos, yaw, vx, vz, Math.max(0, timeToStop * speed));
      assert.ok(ceiling > 0.78);
      assert.ok(gait.feet.some(f => f.y === ANKLE));
      for (const [index, foot] of gait.feet.entries()) {
        const prev = before[index];
        assert.ok(foot.y >= ANKLE && foot.y <= ANKLE + 0.106);
        assert.ok(Math.abs(foot.pitch || 0) <= 3.6 * (foot.y - ANKLE) + 1e-8);
        if (prev.y > ANKLE && foot.y === ANKLE) steps++;
        if (prev.y === ANKLE && foot.y === ANKLE) {
          assert.equal(foot.x, prev.x);
          assert.equal(foot.z, prev.z);
          assert.equal(foot.yaw, prev.yaw);
        }
      }
    }
    assert.ok(steps >= 12);
    assert.equal(gait.swing, null);
    for (const foot of gait.feet) {
      assert.ok(Math.hypot(foot.x - pos.x + foot.side * HIP, foot.z - pos.z) < 0.043);
      assert.ok(Math.abs(angleDelta(foot.yaw, yaw)) < 0.25);
    }
  });
}

test("crossing the angle boundary uses the short turn", () => {
  assert.ok(Math.abs(angleDelta(Math.PI - 0.03, -Math.PI + 0.02) - 0.05) < 1e-8);
});

function soleFixture() {
  const j={LeftFoot:{},RightFoot:{}};
  for(const [side,key] of [["Left","r"],["Right","l"]]){
    const foot=j["src_foot_"+key]={parent:j[side+"Foot"],position:{z:0,y:-.001}};
    j["src_ball_"+key]={parent:foot,position:{z:.117,y:-.108}};
  }
  return j;
}

test("only a calibrated pair of foot and ball chains enables toe roll",()=>{
  const j=soleFixture();
  assert.equal(DeskStride.soles(j)[1].reach,.117);
  assert.equal(DeskStride.soles({}),null);
  for(const invalid of [0,-.3,.5,NaN]){
    j.src_ball_l.position.z=invalid;
    assert.equal(DeskStride.soles(j),null);
  }
  j.src_ball_l.position.z=.117;
  j.src_ball_l.parent=j.LeftFoot;
  assert.equal(DeskStride.soles(j),null);
});

test("toe push-off, swing and heel strike meet the stance curve without sinking",()=>{
  const sole=DeskStride.soles(soleFixture())[0];
  for(let i=0;i<=100;i++){
    const f={x:0,z:0,yaw:Math.PI/2},t=i/100;
    const lift=DeskStride.rollFoot(f,sole,t,.95);
    assert.ok(lift>=0 && lift<.095 && Math.abs(f.z)<1e-6);
    if(i===0)assert.ok(f.pitch>.2 && f.toe<-.2 && f.x>0);
    if(i===50)assert.ok(lift>.025 && f.pitch>0 && f.pitch<.13);
    if(i===100)assert.ok(f.pitch<-.13 && f.toe>0 && f.x<0);
    // Check the heel and articulated toe against the flat deck.
    const p=f.pitch,q=f.toe;
    const heel=lift+.151*(1-Math.cos(p))+.07*Math.sin(p);
    const tip=lift+sole.depth*(1-Math.cos(p))-sole.reach*Math.sin(p)
      +(.151-sole.depth)*(1-Math.cos(p+q))-.085*Math.sin(p+q);
    assert.ok(Math.min(heel,tip)>-1e-8);
  }
});

for(const hz of [20,30,60,120]){
  test("imported walk uses distance and keeps one planted foot at "+hz+" Hz",()=>{
    const pos={x:0,z:0},gait=new FootPlanner(pos,0),soles=DeskStride.soles(soleFixture());
    const landings=[];
    let plantedRoll=false;
    for(let i=0;i<6*hz;i++){
      const prev=gait.feet.map(f=>({...f}));
      pos.z+=1.145/hz;
      gait.update(1/hz,pos,0,0,1.145,10,.064,soles);
      let locked=0;
      for(const [n,f] of gait.feet.entries()){
        assert.ok(f.y>=ANKLE && f.y<ANKLE+.1);
        assert.ok(Math.abs(f.pose.pitch)<=.31&&Math.abs(f.pose.toe)<=.34);
        if(f.y!==ANKLE)continue;
        if(f.pose.pitch>0&&f.pose.toe<0)plantedRoll=true;
        if(prev[n].y>ANKLE)landings.push([n,f.z]);
        else{
          locked++;
          assert.equal(f.x,prev[n].x);
          assert.equal(f.z,prev[n].z);
        }
      }
      assert.ok(locked>=1);
    }
    assert.ok(plantedRoll);
    assert.equal(landings.length,14);
    for(let i=1;i<landings.length;i++){
      assert.notEqual(landings[i][0],landings[i-1][0]);
      assert.ok(Math.abs(landings[i][1]-landings[i-1][1]-.5)<1e-6);
    }
    for(let i=0;i<3*hz;i++){
      const speed=Math.max(0,1.145-3*i/hz),yaw=Math.PI*Math.min(1,Math.max(0,i/hz-.5));
      pos.z+=speed/hz;
      gait.update(1/hz,pos,yaw,0,speed,speed*speed/6,.064,soles);
    }
    assert.equal(gait.swing,null);
    for(const f of gait.feet){
      assert.ok(!f.toe && !f.pitch && f.y===ANKLE);
      assert.ok(Math.abs(angleDelta(Math.PI,f.yaw))<.24);
    }
  });
}

for(const hz of [20,30,60,120]){
  test("arrival radius and braking agree at "+hz+" Hz",()=>{
    const dt=1/hz;
    for(const radius of [.012,.035,.04,.16]){
      let d=4.25,speed=0;
      for(let i=0;i<7*hz&&d>=radius;i++){
        const goal=DeskStride.approach(d,radius,dt);
        const v=Math.min(speed+3.8*dt,1.145,goal.speed,goal.travel/dt);
        assert.ok(speed-v<=5*dt+1e-9);
        d-=v*dt;
        speed=v;
      }
      assert.ok(d<radius&&d>=radius-.001001);
      assert.ok(speed<6*dt);
      assert.equal(DeskStride.approach(0,radius,dt).travel,0);
    }
  });
  test("start, interrupted swing and flat stop respect ankle rates at "+hz+" Hz",()=>{
    const gait=new FootPlanner({x:0,z:0},0),soles=DeskStride.soles(soleFixture());
    const pos={x:0,z:0},dt=1/hz;
    let moved=false;
    for(let i=0;i<hz*3;i++){
      const speed=i<hz?1.15:0;
      pos.z+=speed*dt;
      const before=gait.feet.map(f=>({...f.pose}));
      gait.update(dt,pos,0,0,speed,speed?2:0,.064,soles);
      for(const [k,f] of gait.feet.entries()){
        assert.ok(Math.abs(f.pose.pitch-(before[k].pitch||0))<=5*dt+1e-9);
        assert.ok(Math.abs(f.pose.toe-(before[k].toe||0))<=5.5*dt+1e-9);
        if(f.pose.y>ANKLE+.025)moved=true;
        if(!i&&f.y===ANKLE)assert.equal(f.pose.pitch,0);
      }
    }
    assert.ok(moved);
    for(const {pose} of gait.feet)assert.deepEqual([pose.pitch,pose.toe,pose.y],[0,0,ANKLE]);
  });
}
