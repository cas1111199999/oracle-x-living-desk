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
    let hold=0,fix=.42+random()*.4,dx=0,dy=0;
    s.step=(dt,x,y,action,turn,reduced)=>{
      if(reduced){
        elapsed=hold=tx=ty=gapX=gapY=dx=dy=s.x=s.y=s.close=s.brow=0;
        age=-1;shift=0;previous="";s.due=2;return;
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
        if(age<0&&!reading&&elapsed>1.35&&(s.due<=0||pause||Math.abs(turn)>2.1)){
          age=0;elapsed=0;s.due=2.65+random()*2.65;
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

  // Extrapolate the displayed pose on loss of a reach constraint. Never
  // filter a live hand target or delay ownership transitions.
  function recovery(j,Q){
    const tracks=["Head","LeftUpperArm","LeftForearm","RightUpperArm","RightForearm","RightHand"]
      .map(name=>({node:j[name],prev:Q.Identity(),last:Q.Identity(),start:Q.Identity(),ahead:Q.Identity()}));
    let recorded=0,priorStep=0,time=1,constrained=false;
    const duration=.28,tmp=Q.Identity();
    return (dt,locked,reduced)=>{
      if(reduced||locked)time=1;
      else if(constrained&&recorded){
        time=0;
        for(const t of tracks){
          t.start.copyFrom(t.last);
          const angle=2*Math.acos(unit(Math.abs(Q.Dot(t.prev,t.last))));
          // Babylon slerp selects the short arc, including q versus -q.
          const advance=recorded>1&&priorStep>0?Math.min(.055/priorStep,.14/Math.max(angle,.001)):0;
          Q.SlerpToRef(t.prev,t.last,1+advance,t.ahead);
          t.ahead.normalize();
        }
      }
      constrained=locked&&!reduced;
      time+=dt;
      for(const t of tracks){
        const q=t.node.rotationQuaternion;
        if(time<duration){
          Q.SlerpToRef(t.start,t.ahead,decay(time,.038),tmp);
          Q.SlerpToRef(tmp,q,ease(time/duration),q);
          q.normalize();
        }
        t.prev.copyFrom(t.last);
        t.last.copyFrom(q);
      }
      priorStep=dt;recorded=reduced?0:Math.min(2,recorded+1);
    };
  }
  root.DeskPresence={eyes,spring,recovery};
})(globalThis);
