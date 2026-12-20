/* Simulation-only, renderer-independent character prop handoff. No trading side effects. */
(function(root) {
  "use strict";
  const point = p => {
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) throw new TypeError("Expected finite XYZ");
    return p.slice();
  };
  const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
  function flight(from,to,t,lift=.35) {
    const a=point(from), b=point(to);
    if (!Number.isFinite(t)||!Number.isFinite(lift)||lift<0) throw new RangeError("Invalid flight");
    t=Math.max(0,Math.min(1,t));
    return a.map((v,i)=>v+(b[i]-v)*t+(i===1?4*lift*t*(1-t):0));
  }
  class Handoff {
    constructor(sender,receiver,{duration=.65,lift=.35,tolerance=.035,inspectSeconds=1.2}={}) {
      if (!sender||!receiver||sender===receiver) throw new Error("Distinct operators required");
      if (![duration,lift,tolerance,inspectSeconds].every(Number.isFinite)||duration<=0||lift<0||tolerance<=0||inspectSeconds<0) throw new RangeError("Invalid timing");
      Object.assign(this,{sender,receiver,duration,lift,tolerance,inspectSeconds,state:"held",owner:sender,elapsed:0});
    }
    release(palm,target,receiverReady) {
      if(this.state!=="held"||receiverReady!==true) return false;
      this.from=point(palm); this.to=point(target); this.position=this.from.slice();
      this.owner=null; this.state="flight"; this.elapsed=0; return true;
    }
    update(dt,receiverPalm) {
      if(!Number.isFinite(dt)||dt<0) throw new RangeError("Invalid delta");
      if(this.state==="flight") {
        const palm=point(receiverPalm);
        this.elapsed=Math.min(this.duration,this.elapsed+dt);
        this.position=flight(this.from,this.to,this.elapsed/this.duration,this.lift);
        if(this.elapsed>=this.duration) {
          if(distance(this.position,palm)<=this.tolerance) {
            this.owner=this.receiver; this.state="inspect"; this.elapsed=0; this.position=palm;
          } else { this.state="missed"; }
        }
      } else if(this.state==="inspect") {
        this.position=point(receiverPalm);
        this.elapsed+=dt;
        if(this.elapsed>=this.inspectSeconds) this.state="complete";
      } else if(this.state==="complete") this.position=point(receiverPalm);
      return this.snapshot();
    }
    cancel() {
      if(["complete","missed","cancelled"].includes(this.state)) return false;
      this.state="cancelled"; return true;
    }
    snapshot() { return {state:this.state,owner:this.owner,position:this.position?.slice()??null}; }
  }
  const api={flight,Handoff};
  if(typeof module==="object") module.exports=api; else root.CharacterHandoff=api;
})(globalThis);
