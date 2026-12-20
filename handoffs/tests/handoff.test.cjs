const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../handoff-core.js');
const cases=function cases(api,check){
 const fixture=()=>({id:"demo-1",mode:"simulation",from:"Ruby",to:"Diamond",release:[0,1,0],catch:[3,1,0],inspect:[3.2,.9,0],dock:[3.5,.7,0]});
 for(const hz of [20,30,60]){
  const h=api.create(),x=fixture();check(h.start(x),"start "+hz);check(!h.start({...x,id:"other"}),"exclusive reservation");
  let event,seen=new Set(),last;
  for(let i=0;i<5*hz&&!event;i++){const r=h.update(1/hz,{receiverPalm:x.catch});if(r.frame){seen.add(r.frame.phase);check(r.frame.position.every(Number.isFinite),"finite position");last=r.frame;}event=r.event;}
  check(event?.status==="docked"&&event.id===x.id&&event.position.join()===x.dock.join(),"dock "+hz);
  check(["anticipate","flight","absorb","inspect","dock"].every(p=>seen.has(p)),"all phases "+hz);check(!h.start(x),"duplicate completed");
 }
 const h=api.create(),x=fixture();check(!h.start({...x,mode:"live"}),"live rejected");check(!h.start({...x,to:x.from}),"self pass rejected");check(!h.start({...x,catch:[NaN,0,0]}),"invalid anchor");check(h.start(x),"miss setup");
 let e;for(let i=0;i<100&&!e;i++)e=h.update(.05,{receiverPalm:[99,0,0]}).event;
 check(e?.reason==="missed-catch"&&e.owner===x.from,"miss recovery");check(h.start(x),"retry");check(h.update(.3).event?.reason==="frame-gap","long frame recovery");check(h.start(x),"cancel setup");check(h.cancel().owner===x.from&&!h.snapshot(),"cancel cleanup");
 check(api.arc([0,0,0],[2,0,0],.5,.5).join()==="1,0.5,0","arc midpoint");
};
test('simulation handoffs, ownership, frame rates and recovery',()=>cases(api,(ok,msg)=>assert.ok(ok,msg)));
