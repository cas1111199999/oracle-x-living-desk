// Small, deterministic state per operator. No timers or camera dependencies.
(function(root){
  "use strict";
  const unit=x=>Math.min(1,Math.max(0,x));
  const ease=x=>unit(x)**2*(3-2*unit(x));
  const decay=(dt,h)=>1-Math.pow(2,-dt/h);
  const limit=(x,m)=>Math.min(m,Math.max(-m,x));
  // Exact critically damped response to a constant goal over one substep.
  function spring(rate){
    let x=0,v=0;
    return (goal,dt,reset)=>{
      if(reset){v=x=0;return 0;}
      const d=x-goal,c=v+rate*d,k=Math.exp(-rate*dt);
      x=goal+(d+c*dt)*k;
      v=(v-rate*c*dt)*k;
      return x;
    };
  }
  function eyes(id){
    let seed=1;
    for(const c of id)seed=(Math.imul(31,seed)+c.charCodeAt(0))>>>0;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const s={x:0,y:0,close:0,brow:0,due:1.2+random()*2};
    let elapsed=0,age=-1,previous="",tx=0,ty=0,gapX=0,gapY=0,shift=0;
    let cluster=false;
    let hold=0,fix=.42+random()*.4,dx=0,dy=0;
    s.step=(dt,x,y,action,turn,reduced)=>{
      if(reduced){
        elapsed=hold=tx=ty=gapX=gapY=dx=dy=s.x=s.y=s.close=s.brow=0;
        cluster=false;age=-1;shift=0;previous="";s.due=2;return;
      }
      const watch=action==="flight"||action==="absorb"||action==="anticipate";
      const reading=action==="inspect"||action==="pickup"||action==="dock";
      const changed=previous!==action;
      const distance=Math.hypot(x-tx,y-ty);
      if(distance>.125&&!watch){
        // Leave part of a large gaze shift for a brief corrective movement.
        gapX=(x-s.x)*.16;gapY=(y-s.y)*.16;shift=.095;
      }
      hold=distance<.008&&!changed&&!watch?hold+dt:0;
      if(!hold){dx=dy=0;}
      else if(hold>fix){
        dx=(random()-.5)*.016;dy=(random()-.5)*.010;
        hold=0;fix=.38+random()*.54;
      }
      if(watch)shift=0;
      const k=decay(dt,watch?.021:.026);
      s.x=limit(s.x+(x+dx-(shift>0?gapX:0)-s.x)*k,.30);
      s.y=limit(s.y+(y+dy-(shift>0?gapY:0)-s.y)*k,.24);
      tx=x;ty=y;shift-=dt;
      const brow=action==="anticipate"?.85:action==="flight"?.55:
        action==="absorb"?.22:action==="inspect"?-.48:action==="return"?-.8:0;
      s.brow+=(brow-s.brow)*decay(dt,.076);
      elapsed+=dt;s.due-=dt;
      if(watch){
        // A pending blink can wait until after contact.
        age=-1;s.close=0;
      }else{
        const pause=changed&&(action==="docked"||action==="return"||previous==="reach");
        if(age<0&&!reading&&elapsed>(cluster?.34:1.35)&&(s.due<=0||pause||Math.abs(turn)>2.1)){
          cluster=!cluster&&pause&&random()<.38;
          age=0;elapsed=0;s.due=cluster?.58:2.65+random()*2.65;
        }
        if(age>=0){
          age+=dt;
          s.close=age<.083?ease(age/.083):1-ease((age-.112)/.132);
          if(age>=.244)age=-1;
        }
      }
      previous=action;
    };
    return s;
  }

  // Quaternion dead blend. Start from the last *displayed* rotation
  // and angular velocity, even when another blend is still in flight.
  // Pose locks are authoritative and never incur a contact lag.
  function recovery(j,Q){
    const tracks=Object.entries(j).filter(([name,node])=>node&&
      /^(Head|Spine|Hips|(Left|Right)(UpperArm|Forearm|Hand|Thigh|Shin|Foot))$/.test(name))
      .map(([name,node])=>({node,limb:/Thigh|Shin|Foot|Hips/.test(name),
        prev:Q.Identity(),last:Q.Identity(),start:Q.Identity(),velocity:Q.Identity(),valid:0}));
    let priorStep=0,time=1,previous;
    const duration=.28,tmp=Q.Identity(),id=Q.Identity();
    return (dt,locked,reduced,state=locked?"contact":"free",planted=false)=>{
      const transition=previous!==undefined&&state!==previous;
      previous=state;
      if(reduced||locked)time=1;
      else if(transition){
        time=0;
        for(const t of tracks){
          t.start.copyFrom(t.last);
          Q.Inverse(t.prev).multiplyToRef(t.last,t.velocity);
          if(t.velocity.w<0)t.velocity.scaleInPlace(-1);
          const angle=2*Math.acos(unit(t.velocity.w));
          const rate=t.valid>1&&priorStep>0?Math.min(1/priorStep,10/Math.max(angle,1e-6)):0;
          t.rate=rate;
        }
      }
      time+=dt;
      const advance=(1-Math.exp(-14*time))/14;
      for(const t of tracks){
        const q=t.node.rotationQuaternion;
        if(!q)continue;
        if(time<duration&&t.valid&&!(planted&&t.limb)){
          Q.SlerpToRef(id,t.velocity,advance*t.rate,tmp);tmp.normalize();
          t.start.multiplyToRef(tmp,tmp);
          const u=time/duration;
          Q.SlerpToRef(tmp,q,u*u*u*(10+u*(-15+6*u)),q);q.normalize();
        }
        t.prev.copyFrom(t.last);t.last.copyFrom(q);
        t.valid=reduced?0:Math.min(2,t.valid+1);
      }
      priorStep=dt;
    };
  }
  root.DeskPresence={eyes,spring,recovery};
})(globalThis);
