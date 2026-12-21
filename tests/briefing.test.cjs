const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../living/briefing.js");
const event={id:"evt-1",hop:1,from:"ruby",to:"diamond",kind:"market.signal",finding:"sample change 2.0"};
function setup(){
  const agents=["ruby","diamond","emerald","amethyst"].map(id=>({id,state:"idle"}));
  const group=DeskBriefing.create(agents);
  group.record(event);
  return {agents,group};
}
test("one clock, matched gestures and affect over 20, 30, 60 and 120 Hz",()=>{
  let reference;
  for(const rate of [20,30,60,120]){
    const {agents,group}=setup();
    for(let i=0;i<rate;i++)group.step(1/rate,false);
    assert.equal(group.frame,60);
    const state=agents.flatMap(({response:s})=>[s.a,s.p,s.d,s.nod,s.emphasis]);
    assert.ok(agents[0].response.nod>0 && agents[1].response.emphasis>0);
    assert.equal(agents[1].response.peer,agents[0]);
    assert.equal(agents[3].response.peer,agents[1]);
    reference ||= state;
    state.forEach((x,i)=>assert.ok(Math.abs(x-reference[i])<1e-10));
  }
});
test("simultaneous reports take turns while contact and pending tasks win",()=>{
  const {agents,group}=setup();
  group.record({...event,id:"evt-2",kind:"risk.alert"});
  agents[1].relay={};
  agents[0].relayPending=true;
  for(let i=0;i<60;i++)group.step(1/60,false);
  assert.equal(agents[1].response.emphasis,0);
  assert.equal(agents[0].response.peer,null);
  assert.equal(group.current.id,"evt-1");
  for(let i=0;i<200;i++)group.step(1/60,false);
  assert.equal(group.current.id,"evt-2");
  assert.ok(agents[1].response.p<0);
  group.step(.01,true);
  assert.equal(group.current,null);
  assert.equal(agents[1].response.p,0);
});
test("history is bounded, deduplicated per hop and revocable",()=>{
  const {group}=setup();
  assert.equal(group.record(event),false);
  assert.equal(group.record({...event,hop:2}),true);
  for(let i=2;i<80;i++)group.record({...event,id:"evt-"+i});
  assert.equal(group.history.length,32);
  const row=group.history[0];
  assert.ok(Object.isFrozen(row));
  assert.equal(group.review({...row}),false);
  group.clear();
  assert.equal(group.review(row),false);
  assert.equal(group.history.length,0);
  group.record(event,true);
  assert.equal(group.current,null);
});
test("no voice fallback to remote services, stale callbacks ignored after cancellation",()=>{
  const {group,agents}=setup();
  let u,cancelled=0;
  const local={lang:"en-US",localService:true};
  const voices=[{lang:"en-US",localService:false}];
  const env={SpeechSynthesisUtterance:class{},speechSynthesis:{
    getVoices:()=>voices,speak:v=>u=v,cancel:()=>cancelled++}};
  const start=()=>DeskBriefing.speak(env,"sample",()=>group.frame,()=>{});
  assert.equal(start(),null);
  assert.equal(u,undefined);
  voices.push(local);
  const audio=start();
  assert.equal(u.voice,local);
  group.review(group.history[0],audio);
  group.step(.02,false);
  assert.equal(agents[1].response.mouth,0);
  u.onstart();u.onboundary();
  group.step(.02,false);
  assert.ok(agents[1].response.mouth>0);
  group.stop();group.stop();u.onstart();
  assert.equal(cancelled,1);
  assert.equal(audio.started,false);
  assert.equal(agents[1].response.mouth,0);
});
test("stalled voice times out even without a browser end event",()=>{
  const {group}=setup();
  let stopped=false;
  group.review(group.history[0],{busy:true,stop(){stopped=true;}});
  for(let i=0;i<601;i++)group.step(1/60,false);
  assert.ok(stopped);
  assert.equal(group.current,null);
});
test("review follows one event in hop order with distinct radial facial responses",()=>{
  const {group,agents}=setup();
  group.record({...event,id:"another"});
  group.record({...event,hop:2,from:"diamond",to:"emerald"});
  group.sequence(event.id);
  for(let i=0;i<120;i++)group.step(1/60,false);
  assert.equal(group.current.hop,1);
  assert.ok(agents[1].response.brow>0);
  for(let i=0;i<180;i++)group.step(1/60,false);
  assert.equal(group.current.hop,2);
  assert.ok(agents[2].response.brow<0);
  assert.ok(agents[2].response.lid>agents[1].response.lid);
  group.stop();
  assert.equal(agents[2].response.lid,0);
});
