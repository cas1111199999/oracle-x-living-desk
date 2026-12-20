const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../relay-coordinator.js');
const suite=function suite(api,check){
 const route=(id,kind="market.signal",agents=["ruby","diamond","emerald","amethyst"],stations=["momentum","market","risk","scenario"],expiresAt=20000)=>({id,kind,mode:"simulation",agents,stations,expiresAt});
 const pickup=(c,l,t)=>c.confirmPickup(l.token,{eventId:l.eventId,source:l.source,owner:l.from,confirmed:true},t);
 const dock=(c,l,t,patch={})=>c.settle(l.token,{id:l.token,eventId:l.eventId,status:"docked",owner:"station",receiver:l.to,station:l.destination,reconciled:true,...patch},t);
 const recover=(c,l,t,owner=l.from,station=l.source)=>c.settle(l.token,{id:l.token,eventId:l.eventId,status:"recovered",owner,station,reconciled:true},t);
 {
  const c=api.create();check(c.enqueue(route("relay"),0),"enqueue relay");
  check(!c.enqueue(route("relay"),0),"active ID dedup");
  for(let i=0;i<3;i++){
   const t=i*1000,l=c.claim(t);
   check(l&&l.hop===i&&l.eventId==="relay","preserve original event and hop");
   check(l.custody.type==="station"&&l.custody.id===l.source,"pickup source is actual prior dock");
   check(!dock(c,l,t),"no unconfirmed pickup");
   check(!c.confirmPickup(l.token,{eventId:"other",source:l.source,owner:l.from,confirmed:true},t),"wrong event pickup");
   check(pickup(c,l,t),"confirmed pickup");
   check(!pickup(c,l,t),"no duplicate pickup");
   check(!dock(c,l,t,{station:"wrong"}),"reject wrong dock");
   check(!dock(c,l,t,{reconciled:false}),"require physical reconciliation");
   const r=dock(c,l,t+100);
   check(r.status===(i===2?"complete":"awaiting-pickup"),"hop status");
   check(r.custody.id===l.destination&&r.completedHops===i+1,"custody preserved");
   check(!dock(c,l,t+100),"duplicate completion ignored");
  }
  check(!c.enqueue(route("relay"),3100),"completed dedup");check(c.snapshot().active.length===0,"all reservations released");
 }
 {
  const c=api.create();
  check(c.enqueue(route("routine","scenario.update",["ruby","diamond"],["momentum","market"]),0),"routine");
  check(c.enqueue(route("urgent","risk.alert",["emerald","ruby"],["risk","momentum"]),0),"urgent");
  check(c.enqueue(route("free","market.signal",["diamond","amethyst"],["market","scenario"]),0),"independent");
  const a=c.claim(0),b=c.claim(0);check(a.eventId==="urgent","priority first");check(b.eventId==="free","independent transfers parallel");
  check(c.claim(0)===null,"capacity");
  check(pickup(c,a,0),"urgent pickup");check(pickup(c,b,0),"free pickup");dock(c,a,1);dock(c,b,1);
  check(c.claim(1,{stations:["market"]})===null,"external station reservation");check(c.claim(1,{agents:["ruby"]})===null,"external agent reservation");check(c.claim(1).eventId==="routine","queued job resumes");
 }
 {
  const c=api.create({leaseMs:100,maxActive:2});
  c.enqueue(route("first","market.signal",["ruby","diamond"],["momentum","market"]),0);c.enqueue(route("second","risk.alert",["emerald","ruby"],["risk","momentum"]),1);
  const a=c.claim(1,{agents:["emerald"]});check(a.eventId==="first","blocked risk agent permits independent available job");
  check(pickup(c,a,1),"first pickup");check(c.cancellations(101)[0].cancelReason==="lease-timeout","timeout requests cancellation");check(c.claim(101)===null,"timeout does not free occupied actors");
  check(recover(c,a,101,"wrong")===null,"wrong recovery owner rejected");
  check(recover(c,a,101).status==="recovered","confirmed recovery");
  check(c.claim(101).eventId==="second","release only after recovery");
 }
 {
  const c=api.create();c.enqueue(route("cancel"),0);const l=c.claim(0);check(c.cancel("cancel",0),"cancel request");
  check(!pickup(c,l,0),"no pickup after cancel");
  check(recover(c,l,0,"station").custody.id===l.source,"cancel before pickup restores station");
  check(!c.cancel("cancel",0),"terminal cancel ignored");
  c.enqueue(route("late"),1);const k=c.claim(1);pickup(c,k,1);c.cancel("late",2);
  check(dock(c,k,3).status==="stopped-after-dock","late physical dock reconciled without next hop");
  check(c.claim(3)===null,"no replay");
 }
 {
  const c=api.create({maxJobs:1,historyLimit:2});
  check(!c.enqueue({...route("live"),mode:"live"},0),"reject live");
  check(!c.enqueue({...route("bad"),kind:"order.submit"},0),"reject execution kind");
  check(!c.enqueue({...route("duplicate-agent"),agents:["ruby","ruby"],stations:["a","b"]},0),"reject duplicate actors");
  check(!c.enqueue(route("expired","market.signal",["ruby","diamond"],["a","b"],0),0),"reject expired");
  const x=route("short","market.signal",["ruby","diamond"],["a","b"],5);check(c.enqueue(x,0),"enqueue short");
  x.agents[0]="mutated";check(c.snapshot().queued[0].from==="ruby","input copied");
  check(!c.enqueue(route("overflow"),0),"bounded jobs");
  check(c.claim(5)===null&&c.snapshot().history[0].status==="expired","queued expiry");
  check(c.enqueue(route("next"),5),"capacity restored");
  const s=c.snapshot();s.queued[0].custody.id="bad";check(c.snapshot().queued[0].custody.id==="momentum","snapshot defensive copy");
  let threw=false;try{c.claim(4);}catch(e){threw=e instanceof RangeError;}check(threw,"reject backward time");
 }
 {
  const c=api.create({leaseMs:1000});c.enqueue(route("stale","market.signal",["ruby","diamond"],["a","b"],10),0);const l=c.claim(0);pickup(c,l,0);check(c.cancellations(10)[0].cancelReason==="ttl","active TTL requests cancellation");check(dock(c,l,11).status==="stopped-after-dock","expired physical dock reconciled");
 }
};
test('relay coordinator: priority, custody, reservations, cancellation, expiry and bounded intake',()=>suite(api,(ok,msg)=>assert.ok(ok,msg)));
