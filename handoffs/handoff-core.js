(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OracleHandoffs=factory();})(typeof globalThis==='object'?globalThis:this, function factory(){
  "use strict";
  const finite=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
  const copy=p=>p.slice();
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const smooth=x=>x*x*(3-2*x);
  const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  function arc(a,b,t,height){const p=lerp(a,b,t);p[1]+=4*height*t*(1-t);return p;}
  function create(){
    let job=null, time=0, completed=new Set();
    const limits={anticipate:.45,flight:.8,absorb:.28,inspect:1.1,dock:.45};
    const next={anticipate:"flight",flight:"absorb",absorb:"inspect",inspect:"dock",dock:"complete"};
    function start(x){
      if(job||!x||x.mode!=="simulation"||typeof x.id!=="string"||!x.id||completed.has(x.id)||typeof x.from!=="string"||!x.from||typeof x.to!=="string"||!x.to||x.from===x.to||![x.release,x.catch,x.inspect,x.dock].every(finite))return false;
      const d=dist(x.release,x.catch);
      if(d<.25||d>6)return false;
      job={id:x.id,from:x.from,to:x.to,release:copy(x.release),catch:copy(x.catch),inspect:copy(x.inspect),dock:copy(x.dock),height:clamp(d*.28,.18,1.1),phase:"anticipate",elapsed:0};
      time=0;return true;
    }
    function cancel(reason="cancelled"){if(!job)return null;const out={id:job.id,status:"recovered",reason,owner:job.from,position:copy(job.release)};job=null;return out;}
    function snapshot(){
      if(!job)return null;
      const j=job,t=clamp(j.elapsed/limits[j.phase],0,1),s=smooth(t);
      let p=j.release,owner=j.from;
      if(j.phase==="flight"){p=arc(j.release,j.catch,t,j.height);owner="in-transit";}
      else if(j.phase==="absorb"){p=lerp(j.catch,j.inspect,s*.28);owner=j.to;}
      else if(j.phase==="inspect"){p=lerp(j.catch,j.inspect,.28+.72*smooth(clamp(t*2,0,1)));owner=j.to;}
      else if(j.phase==="dock"){p=lerp(j.inspect,j.dock,s);owner=j.to;}
      return {id:j.id,from:j.from,to:j.to,phase:j.phase,progress:t,position:copy(p),owner,receiveTarget:copy(j.catch),gazeTarget:copy(p),senderReach:j.phase==="anticipate"?s:0,receiverReach:j.phase==="anticipate"?s:j.phase==="flight"?1:0,time};
    }
    function update(dt,anchors={}){
      if(!Number.isFinite(dt)||dt<0)throw new RangeError("dt must be finite and nonnegative");
      if(!job)return {frame:null,event:null};
      // Bound catch-up work; hidden-tab recovery is explicit, not a skipped catch.
      if(dt>.25)return {frame:null,event:cancel("frame-gap")};
      let remaining=dt;
      while(job&&remaining>0){
        const j=job,step=Math.min(remaining,limits[j.phase]-j.elapsed);
        j.elapsed+=step;time+=step;remaining-=step;
        if(j.elapsed+1e-9<limits[j.phase])break;
        if(j.phase==="flight"&&(!finite(anchors.receiverPalm)||dist(anchors.receiverPalm,j.catch)>.12))return {frame:null,event:cancel("missed-catch")};
        const phase=next[j.phase];
        if(phase==="complete"){
          const event={id:j.id,status:"docked",owner:"station",receiver:j.to,position:copy(j.dock)};
          completed.add(j.id);if(completed.size>512)completed.delete(completed.values().next().value);
          job=null;return {frame:null,event};
        }
        j.phase=phase;j.elapsed=0;
      }
      return {frame:snapshot(),event:null};
    }
    return {start,update,snapshot,cancel};
  }
  return {create,arc};
});
