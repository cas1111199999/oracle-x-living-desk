(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OracleRelayCoordinator=factory();})(typeof globalThis==='object'?globalThis:this, function factory(){
 "use strict";
 const priorities={"risk.alert":3,"market.signal":2,"scenario.update":1};
 const idOk=v=>typeof v==="string"&&/^[a-zA-Z0-9_.-]{1,96}$/.test(v);
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 function create({maxJobs=32,maxActive=2,historyLimit=512,leaseMs=15000}={}){
  if(!integer(maxJobs,1,256)||!integer(maxActive,1,16)||!integer(historyLimit,1,4096)||!integer(leaseMs,100,120000))throw new RangeError("Invalid coordinator limits");
  let clock=0,seq=0;
  const jobs=new Map(),leases=new Map(),history=new Map();
  const copyCustody=x=>({...x});
  const leg=j=>({from:j.agents[j.hop],to:j.agents[j.hop+1],source:j.stations[j.hop],destination:j.stations[j.hop+1]});
  const copyLease=l=>({...l, ...leg(l.job),eventId:l.job.id,hop:l.job.hop,kind:l.job.kind,custody:copyCustody(l.job.custody),job:undefined});
  function terminal(j,status,reason){
   jobs.delete(j.id);
   const out={id:j.id,status,reason,completedHops:j.hop,custody:copyCustody(j.custody)};
   history.set(j.id,out);
   if(history.size>historyLimit)history.delete(history.keys().next().value);
   return {...out,custody:copyCustody(out.custody)};
  }
  function advance(now){
   if(!Number.isFinite(now)||now<clock)throw new RangeError("Use a monotonic clock in milliseconds");
   clock=now;
   for(const j of jobs.values()){
    if(j.state==="queued"&&j.expiresAt<=now)terminal(j,"expired","ttl");
    if(j.state==="leased"){
     const l=leases.get(j.token);
     if(!l.cancelReason&&(j.expiresAt<=now||l.deadline<=now))l.cancelReason=j.expiresAt<=now?"ttl":"lease-timeout";
    }
   }
  }
  function enqueue(x,now){
   advance(now);
   if(!x||x.mode!=="simulation"||!idOk(x.id)||!Object.hasOwn(priorities,x.kind)||!Number.isFinite(x.expiresAt)||x.expiresAt<=now||!Array.isArray(x.agents)||!Array.isArray(x.stations)||!integer(x.agents.length,2,5)||x.stations.length!==x.agents.length||!x.agents.every(idOk)||!x.stations.every(idOk)||new Set(x.agents).size!==x.agents.length||x.stations.some((s,i)=>i>0&&s===x.stations[i-1]))return false;
   if(jobs.has(x.id)||history.has(x.id)||jobs.size>=maxJobs)return false;
   jobs.set(x.id,{id:x.id,kind:x.kind,agents:x.agents.slice(),stations:x.stations.slice(),hop:0,expiresAt:x.expiresAt,seq:seq++,state:"queued",custody:{type:"station",id:x.stations[0]}});
   return true;
  }
  function claim(now,{agents=[],stations=[]}={}){
   advance(now);
   if(leases.size>=maxActive)return null;
   if(!Array.isArray(agents)||!Array.isArray(stations))throw new TypeError("Blocked resources must be arrays");
   const busyA=new Set(agents),busyS=new Set(stations);
   for(const l of leases.values()){
    const a=leg(l.job);busyA.add(a.from);busyA.add(a.to);busyS.add(a.source);busyS.add(a.destination);
   }
   const queued=[...jobs.values()].filter(j=>j.state==="queued").sort((a,b)=>priorities[b.kind]-priorities[a.kind]||a.seq-b.seq);
   for(const j of queued){
    const a=leg(j);
    if(busyA.has(a.from)||busyA.has(a.to)||busyS.has(a.source)||busyS.has(a.destination))continue;
    const token="relay:"+j.id+":"+j.hop+":"+j.seq;
    const l={token,job:j,deadline:Math.min(j.expiresAt,now+leaseMs),pickedUp:false,cancelReason:null};
    j.state="leased";j.token=token;leases.set(token,l);
    return copyLease(l);
   }
   return null;
  }
  // Renderer/parent scheduler must attest to actual pickup of this event.
  function confirmPickup(token,e,now){
   advance(now);
   const l=leases.get(token);
   if(!l||l.pickedUp||l.cancelReason||!e||e.eventId!==l.job.id||e.source!==leg(l.job).source||e.owner!==leg(l.job).from||e.confirmed!==true)return false;
   l.pickedUp=true;l.job.custody={type:"agent",id:e.owner};return true;
  }
  function cancel(id,now){
   advance(now);
   const j=jobs.get(id);if(!j)return false;
   if(j.state==="queued"){terminal(j,"cancelled","requested");return true;}
   const l=leases.get(j.token);l.cancelReason=l.cancelReason||"requested";return true;
  }
  // Do not free resources on timeout/cancel before the renderer reconciles custody.
  function cancellations(now){
   advance(now);
   return [...leases.values()].filter(l=>l.cancelReason).map(copyLease);
  }
  function settle(token,e,now){
   advance(now);
   const l=leases.get(token);
   if(!l||!e||e.id!==token||e.eventId!==l.job.id||e.reconciled!==true)return null;
   const j=l.job,a=leg(j);
   if(e.status==="docked"){
    if(!l.pickedUp||e.owner!=="station"||e.receiver!==a.to||e.station!==a.destination)return null;
    j.custody={type:"station",id:a.destination};j.hop++;
   }else if(e.status==="recovered"){
    if(l.pickedUp){
     if(e.owner===a.from)j.custody={type:"agent",id:a.from};
     else if(e.owner==="station"&&e.station===a.source)j.custody={type:"station",id:a.source};
     else return null;
    }else{
     if(e.owner!=="station"||e.station!==a.source)return null;
     j.custody={type:"station",id:a.source};
    }
   }else return null;
   leases.delete(token);delete j.token;
   if(e.status==="recovered")return terminal(j,"recovered",l.cancelReason||"transfer-recovery");
   if(l.cancelReason)return terminal(j,"stopped-after-dock",l.cancelReason);
   if(j.hop===j.agents.length-1)return terminal(j,"complete","all-hops-docked");
   j.state="queued";
   return {id:j.id,status:"awaiting-pickup",completedHops:j.hop,custody:copyCustody(j.custody)};
  }
  function snapshot(){
   return {clock,queued:[...jobs.values()].filter(j=>j.state==="queued").map(j=>({id:j.id,kind:j.kind,hop:j.hop,...leg(j),custody:copyCustody(j.custody),expiresAt:j.expiresAt})),active:[...leases.values()].map(copyLease),history:[...history.values()].map(h=>({...h,custody:copyCustody(h.custody)}))};
  }
  return {enqueue,claim,confirmPickup,cancel,cancellations,settle,snapshot};
 }
 return {create};
});
