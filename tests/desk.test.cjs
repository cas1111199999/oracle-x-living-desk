const {test} = require("node:test");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {runInNewContext}=require("node:vm");
const assert=require("node:assert/strict");

function load(path,globals) {
  runInNewContext(readFileSync(join(__dirname,"..",path),"utf8"),globals);
  return globals;
}

test("simulated evidence chooses a route by intent and sample strength",()=>{
  const {DeskRelays:{route}}=load("living/relays.js",{BABYLON:{},DeskPose:{}});
  const names=(type,score)=>route({type,payload:{score}})?.join("/");
  assert.equal(names("risk.alert"),"emerald/amethyst");
  assert.equal(names("scenario.update"),"amethyst/diamond");
  assert.equal(names("market.signal",.72),"ruby/diamond");
  assert.equal(names("market.signal",.9),"ruby/diamond/emerald/amethyst");
  assert.equal(names("market.signal",NaN),undefined);
  assert.equal(names("order"),undefined);
});

test("dashboard bus rejects live, malformed and replayed data across the old 200-ID boundary",()=>{
  const html=readFileSync(join(__dirname,"../index.html"),"utf8");
  const src=html.slice(html.indexOf("class EventBus"),html.indexOf("const eventBus ="));
  const allowed=html.slice(html.indexOf("const ALLOWED_EVENTS"),html.indexOf("const logEl"));
  const bus=runInNewContext(allowed+src+"\nnew EventBus()",{logMsg(){}});
  const sample={version:1,mode:"simulation",type:"risk.alert",payload:{riskLevel:.9},id:"evt"};
  let count=0;
  bus.on(()=>count++);
  for(const bad of [{id:"/"},{type:"order"},{mode:"live"},{payload:null},{version:2}])
    assert.equal(bus.emit({...sample,...bad}),false);
  for(let i=0;i<230;i++) assert.ok(bus.emit({...sample,id:"e-"+i}));
  assert.equal(bus.emit({...sample,id:"e-2"}),false);
  assert.equal(count,230);
});

test("steering sidesteps head-on traffic and keeps bodies outside stations",()=>{
  const {DeskPose}=load("living/pose.js",{BABYLON:{}});
  const actor=(x,z)=>({root:{position:{x,z}}});
  const a=actor(0,0), b=actor(0,.85), sep={x:0,z:0};
  DeskPose.avoid(a,[a,b],{x:0,z:1},sep);
  assert.ok(sep.x>0);
  a.root.position.z=.3;
  DeskPose.constrain(a,[a,b],[]);
  assert.ok(b.root.position.z-a.root.position.z>=.689);
  const station=actor(0,-.2);
  DeskPose.constrain(a,[a],[station]);
  assert.ok(a.root.position.z-station.root.position.z>=.779);
});
