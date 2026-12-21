// The coordinator owns leases and station custody. Each lane owns exactly one
// visual during a hop. No outputs feed the event bus, a network or an order API.
(function (root) {
  "use strict";
  const V=BABYLON.Vector3;
  const {nearby,bearing,palm,perform}=DeskPose;
  const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
  const near=(a,b)=>V.Distance(a,b)<.035;
  const head=a=>nearby(a,0,1.62,0);
  const turn=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const facing=a=>Math.abs(turn(a.root.rotation.y,a.relay.yaw))<.025;
  const ready=a=>near(a.root.position,a.relay.goal) && facing(a) && !a.gait.swing;
  const role = {ruby:"momentum",diamond:"market",emerald:"risk",amethyst:"scenario"};
  function route(event) {
    if (event.type==="risk.alert") return ["emerald","amethyst"];
    if (event.type==="scenario.update") return ["amethyst","diamond"];
    if (event.type==="market.signal" && Number.isFinite(event.payload?.score)) return event.payload.score>=.8 ?
      ["ruby","diamond","emerald","amethyst"] : ["ruby","diamond"];
    return null;
  }

  function create({scene,agents,stations,solve,log,briefing}) {
    const coordinator=OracleRelayCoordinator.create({maxJobs:8,leaseMs:22000,historyLimit:128});
    const byId=Object.fromEntries(agents.map(a=>[a.id,a]));
    const desk=Object.fromEntries(stations.map(s=>[s.id,s]));
    const jobs=new Map(), active=new Map();
    const slots=[0,1].map(i=>DeskHologram.create(scene,i));
    const prefers=matchMedia("(prefers-reduced-motion: reduce)");
    const metrics={completed:0,recovered:0,latency:null,last:null};
    let stopping=false,reduced=prefers.matches, due=0;
    function enqueue(evt) {
      const ids=route(evt);
      if (!ids || evt.mode!=="simulation") return false;
      for (const a of agents) a.pulse=evt.type==="risk.alert" ? "risk" : "momentum";
      if (reduced) {
        log("Oracle · SIM",evt.id+" · "+ids.map(i=>byId[i].name).join(" → ")+" · text only");
        return true;
      }
      const now=performance.now(), path=ids.map(i=>role[i]);
      if (!coordinator.enqueue({id:evt.id,kind:evt.type,agents:ids,stations:path,
          mode:"simulation",expiresAt:now+90000},now)) {
        log("Desk","Presentation skipped · busy or duplicate "+evt.id);
        return false;
      }
      jobs.set(evt.id,{id:evt.id,kind:evt.type,station:path[0],port:"source",
        samples:desk[path[0]].history.slice(),findings:[],started:now});
      due=0;
      return true;
    }

    function phase(l,name) {
      l.phase=name;
      l.t=0;
      l.a.relay.action=l.b.relay.action=name;
    }
    function reserve(a,station,yaw) {
      a.relay={goal:station.standPos,yaw,yawHead:a.head.rotation.y,pitch:a.head.rotation.x};
      a.state="relay";
      station.reservedBy=a.id;
      station.signal.setEnabled(false);
    }
    function start(lease) {
      const a=byId[lease.from],b=byId[lease.to];
      const source=desk[lease.source],dest=desk[lease.destination];
      const job=jobs.get(lease.eventId), slot=slots.pop();
      const origin=source[job.port];
      const l={lease,job,slot,a,b,source,dest,origin,core:OracleHandoffs.create()};
      reserve(a,source,bearingAt(source.standPos,source.root.position));
      reserve(b,dest,bearingAt(dest.standPos,source.standPos));
      slot.prepare(job,b,origin);
      active.set(lease.token,l);
      phase(l,"approach");
      log(a.name,job.id+" → "+b.name+" · hop "+(lease.hop+1));
    }
    const bearingAt=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
    function free(a,st) {
      a.relay=null;
      a.state="idle";
      a.stateTimer=1.1;
      a.pulse="docked";
      if (st.reservedBy===a.id) st.reservedBy=null;
      st.resetSignal();
      st.signal.setEnabled(true);
    }
    function settle(l,recovered) {
      const {lease,job,slot,a,b,source,dest}=l;
      const station=recovered ? source : dest;
      const actual=recovered ? l.origin : dest.dock;
      if (!near(slot.tile.position,actual) || slot.tile.metadata.eventId!==job.id) return;
      const now=performance.now();
      const result=coordinator.settle(lease.token,{
        id:lease.token,eventId:job.id,status:recovered ? "recovered" : "docked",
        owner:"station",receiver:b.id,station:station.id,reconciled:true
      },now);
      if (!result) throw Error("Unreconciled lease "+lease.token);
      job.station=station.id;
      if (!recovered) {
        job.port="dock";
        const v=job.samples, latest=v.at(-1);
        const elevated=v.filter(x=>x>=75).length;
        const finding={
          diamond:"sample change "+(latest-v.at(-2)).toFixed(1),
          emerald:elevated+" elevated sample"+(elevated===1?"":"s"),
          amethyst:"scenario range "+Math.min(...v).toFixed(0)+"–"+Math.max(...v).toFixed(0)
        }[b.id];
        job.findings.push(finding);
        log(b.name,job.id+" · "+finding);
      }
      active.delete(lease.token);
      slot.hide();
      slots.push(slot);
      free(a,source);
      free(b,dest);
      due=0;
      if(!recovered)briefing?.record({id:job.id,kind:job.kind,hop:result.completedHops,
        from:a.id,to:b.id,finding:job.findings.at(-1)},stopping||reduced||result.status==="stopped-after-dock");
      const message=job.id+" · "+result.completedHops+(result.completedHops===1 ? " hop · " : " hops · ");
      if (result.status==="awaiting-pickup") {
        log(b.name,message+"stored at "+dest.label);
        return;
      }
      jobs.delete(job.id);
      metrics.latency=now-job.started;
      metrics.last={id:job.id,status:result.status,station:station.id,hops:result.completedHops};
      if (result.status==="complete") {
        metrics.completed++;
        // A local presentation receipt only. No execution callback or bus output.
        metrics.receipt=Object.freeze({id:job.id,findings:Object.freeze(job.findings.slice())});
        log("Oracle · SIM",message+job.findings.join(" · "));
      } else {
        metrics.recovered++;
        log("Desk",message+station.label+" · "+(l.reason || result.reason));
      }
    }
    function recover(l,reason,instant=false) {
      // Contact already committed to the destination. A late stop ends
      // this chain there instead of replaying the object back to source.
      if (l.phase==="docked") return settle(l,false);
      if (l.phase!=="return") {
        l.contact?.cancel();
        l.core.cancel(reason);
        l.reason=reason;
        l.returnFrom=l.slot.tile.position.clone();
        l.slot.plot(l.origin,0,0);
        phase(l,"return");
      }
      if (instant) {
        l.slot.move(l.origin,l.source.id);
        settle(l,true);
      }
    }
    function stop(reason="cancelled",instant=false) {
      const now=performance.now();
      stopping=true;
      briefing?.stop();
      for (const id of jobs.keys()) coordinator.cancel(id,now);
      for (const l of active.values()) recover(l,reason,instant);
      for (const id of jobs.keys()) {
        if (![...active.values()].some(l=>l.job.id===id)) jobs.delete(id);
      }
      due=0;
      stopping=false;
    }
    function schedule(now) {
      const snapshot=coordinator.snapshot();
      const waiting=new Set(), wanted=new Set();
      for (const l of snapshot.queued) {
        waiting.add(l.from); waiting.add(l.to);
        wanted.add(l.source); wanted.add(l.destination);
      }
      for (const id of jobs.keys()) {
        if (!snapshot.queued.some(q=>q.id===id) && !snapshot.active.some(q=>q.eventId===id)) {
          jobs.delete(id);
          log("Desk",id+" · queued presentation expired");
        }
      }
      for(const s of stations) s.relayPending=wanted.has(s.id);
      for(const a of agents) {
        a.relayPending=waiting.has(a.id);
        if (a.relay) continue;
        // Redirect patrols only. Never interrupt an existing contact.
        if ((a.state==="navigate" || a.state==="depart") &&
            (waiting.has(a.id) || wanted.has(a.targetStation?.id))) {
          a.releaseStation(); a.exitPos=null; a.state="idle";
        }
      }
      const blocked={
        agents:agents.filter(a=>a.state!=="idle" || a.pendingStation || a.loading).map(a=>a.id),
        stations:stations.filter(s=>s.reservedBy || s.requestedBy).map(s=>s.id)
      };
      let lease;
      while(slots.length && (lease=coordinator.claim(now,blocked))) start(lease);
      // A third operator standing at the reserved port must clear the aisle.
      for (const a of agents) {
        if (a.state!=="idle") continue;
        for (const l of active.values()) {
          const st=[l.source,l.dest].find(s=>V.Distance(s.standPos,a.root.position)<.91);
          if (!st) continue;
          a.exitPos=st.exitPos;
          a.state="depart"; a.stateTimer=2;
          break;
        }
      }
    }
    function before() {
      const now=performance.now();
      if (!jobs.size && due===Infinity) return;
      for(const l of coordinator.cancellations(now)) {
        recover(active.get(l.token),l.cancelReason);
      }
      if(now>=due) {
        schedule(now);
        due=jobs.size ? now+180 : Infinity;
      }
    }

    function step(l,dt) {
      const {a,b,source,dest,slot,job,lease,core,origin}=l;
      l.t+=dt;
      const t=l.t;
      a.relay.grip=l.phase==="carry"?.88:l.phase==="pickup"?.87*smooth((t-.38)/.17):0;
      b.relay.grip=l.phase==="verify"?.6:0;
      b.relay.recoil=0;
      const act=(who,target,weight,look,extras)=>perform(who,target,weight,look,dt,solve,extras);
      const receive=()=>nearby(b,.17,1.43,.4);
      const hold=()=>nearby(a,.19,1.32,.37);
      const see=()=>act(b,null,0,head(a));
      slot.tile.rotation.set(.35,l.t*2,.3);
      switch(l.phase) {
        case "approach":
          act(a,null,0,origin);
          see();
          if (ready(a) && ready(b)) phase(l,"pickup");
          break;
        case "pickup": {
          const p=act(a,origin,smooth(t/.52),origin);
          act(b,receive(),smooth(t/.66)*.5,p,{gesture:.35*smooth(t/.6)});
          if (t>=.55 && near(p,origin) && job.station===source.id &&
              near(slot.tile.position,p) && slot.tile.metadata.eventId===job.id) {
            if(!coordinator.confirmPickup(lease.token,{eventId:job.id,source:source.id,
                owner:a.id,confirmed:true},performance.now())) return recover(l,"pickup rejected");
            slot.move(p,a.id);
            a.relay.yaw=bearing(a,b.root.position);
            phase(l,"carry");
          } else if(t>1.5) recover(l,"pickup missed");
          break;
        }
        case "carry": {
          const p=act(a,V.Lerp(origin,hold(),smooth(t/.24)),1,head(b));
          slot.move(p,a.id);
          act(b,receive(),.5+.5*smooth(t/.7),p,{gesture:.35*(1-smooth(t/.7))});
          if(t>.64 && ready(a) && ready(b)) {
            l.release=nearby(a,.15,1.47,.43);
            l.catch=receive();
            if(!core.start({id:lease.token,mode:"simulation",from:a.id,to:b.id,
                release:l.release.asArray(),catch:l.catch.asArray(),
                inspect:nearby(b,.1,1.49,.36).asArray(),dock:dest.dock.asArray()})) {
              return recover(l,"unreachable arc");
            }
            phase(l,"anticipate");
          }
          break;
        }
        case "return": {
          const u=smooth(t/.55);
          const p=V.Lerp(l.returnFrom,origin,u);
          p.y+=.28*Math.sin(u*Math.PI);
          slot.move(p,u===1 ? source.id : "returning");
          act(a,null,0,p,{nod:.12*Math.sin(Math.PI*u)});
          act(b,null,0,p);
          if(u===1) settle(l,true);
          break;
        }
        case "verify": {
          const p=act(b,dest.dock,1,dest.dock);
          act(a,null,0,head(b),{gesture:.35});
          slot.move(p,b.id);
          if(near(p,dest.dock) && t>.12) {
            slot.move(dest.dock,dest.id);
            phase(l,"docked");
          } else if(t>.85) recover(l,"dock missed");
          break;
        }
        case "docked":
          act(b,dest.dock,1-smooth(t/.4),head(a),{nod:.16*Math.sin(Math.PI*smooth(t/.4))});
          act(a,null,0,head(b));
          slot.tile.scaling.setAll(1-smooth(t/.4));
          if(t>=.4) {slot.tile.scaling.setAll(1);settle(l,false);}
          break;
        default: {
          // During flight the receiving hand is already extended. Measure
          // the actual world joint, including any active local GLB profile.
          let measured=palm(b);
          if(l.phase==="flight"){
            const f0=core.snapshot(), u=f0.progress;
            const lead=Math.min(1,u+.075);
            const h=Math.min(1.1,Math.max(.18,.28*V.Distance(l.release,l.catch)));
            const look=V.FromArray(OracleHandoffs.arc(l.release.asArray(),l.catch.asArray(),lead,h));
            const adjust=Math.sin(Math.PI*u)*(1-smooth((u-.58)/.29));
            const reach=nearby(b,.17,1.43+.07*adjust,.40+.034*adjust);
            measured=act(b,reach,1,look,{lean:.09*Math.sin(Math.PI*u)});
          }
          const {frame:f,event}=core.update(slot.pinned() ? 0 : dt,{receiverPalm:measured.asArray()});
          if(event) {
            if(event.status!=="docked") return recover(l,event.reason);
            phase(l,"verify");
            return;
          }
          if(f.phase!==l.phase) {
            if(f.phase==="flight" && !near(slot.tile.position,l.release)) return recover(l,"release missed");
            if(f.phase==="flight"){
              // Noel owns the event, visual and station lease throughout. GPT's
              // shorter tolerance gates release and acceptance on the same clock.
              const lift=Math.min(1.1,Math.max(.18,.28*V.Distance(l.release,l.catch)));
              l.contact=new CharacterHandoff.Handoff(a.id,b.id,{duration:.8,lift,tolerance:.035});
              const readyNow=near(act(b,l.catch,1,l.release),l.catch)&&facing(b);
              if(!l.contact.release(slot.tile.position.asArray(),l.catch.asArray(),readyNow))
                return recover(l,"receiver not ready");
            }
            if(f.phase==="absorb") {
              if(l.contact.update(.8,measured.asArray()).state!=="inspect")return recover(l,"missed-catch");
              l.error=V.Distance(measured,l.catch);
              log(b.name,job.id+" · caught · "+(100*l.error).toFixed(1)+" cm");
            }
            if(f.phase==="inspect") log(b.name,job.id+" · tap a layer to hold the chart");
            phase(l,f.phase);
          }
          const u=f.progress;
          const point=V.FromArray(f.position);
          if(f.phase==="anticipate") {
            a.relay.grip=.9*(1-smooth((u-.55)/.36));
            const wind=Math.sin(Math.PI*Math.min(1,u/.8));
            const target=V.Lerp(hold(),l.release,smooth((u-.25)/.52));
            target.y-=.135*wind;
            const p=act(a,target,1,head(b),{lean:.14*wind});
            act(b,l.catch,1,p);
            slot.move(p,a.id);
          } else if(f.phase==="flight") {
            const follow=l.release.add(new V(0,.1*Math.sin(Math.PI*Math.min(1,u*3)),0));
            act(a,follow,1-smooth((u-.18)/.7),point);
            if (!l.t) act(b,l.catch,1,point);
            const check=l.contact.update(Math.max(0,u*.8-l.contact.elapsed),measured.asArray());
            if(check.state!=="flight")return recover(l,"flight mismatch");
            slot.move(V.FromArray(check.position),"in-transit",true);
            slot.tile.rotation.x=u*2*Math.PI;
          } else {
            const recoil=f.phase==="absorb" ? Math.sin(Math.PI*u) : 0;
            const inspect=f.phase==="inspect";
            b.relay.recoil=recoil;
            b.relay.grip=inspect?.73:f.phase==="absorb"?.95*smooth(u*2.7):.73-.15*u;
            if(inspect && u>.20) b.relay.yaw=bearing(b,dest.root.position);
            let target=nearby(b,.1,1.49,.36);
            if(f.phase==="absorb") {
              target=V.Lerp(l.catch,target,smooth(u));
              target.y-=.105*recoil;
              const incoming=l.catch.subtract(l.release).normalize();
              target.addInPlace(incoming.scale(.067*recoil));
            }
            if(f.phase==="dock") target=V.Lerp(target,dest.dock,smooth(u));
            const nod=inspect ? Math.sin(Math.PI*u) : 0;
            // Inspect the raised data, then return attention to the dock.
            const look=target.clone();
            if(inspect){
              const read=smooth(u*5)*(1-smooth((u-.78)/.22));
              look.y+=.56*read;
              look.x+=Math.cos(b.root.rotation.y)*.17*Math.sin(2*Math.PI*u)*read;
              look.z-=Math.sin(b.root.rotation.y)*.17*Math.sin(2*Math.PI*u)*read;
            }
            const p=act(b,target,1,look,{lean:-.14*recoil,nod:.05*nod,gesture:nod});
            act(a,null,0,head(b),{gesture:.6*nod});
            slot.move(p,b.id);
            if (inspect) {
              const center=V.Lerp(p,a.root.position,.18);
              center.y=p.y;
              slot.plot(center,u,dt);
            } else slot.plot(p,0,dt);
          }
        }
      }
    }
    function update(dt) { for(const l of active.values()) step(l,dt); }
    function mode(value) {
      reduced=value;
      if(reduced) stop("reduced motion",true);
    }
    return {enqueue,before,update,stop,active,jobs,metrics,mode,prefers,
      get reduced(){return reduced;},get busy(){return jobs.size>0;}};
  }
  root.DeskRelays={create,route};
})(globalThis);
