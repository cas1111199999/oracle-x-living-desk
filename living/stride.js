// Motion capture supplies weight transfer and arm timing. The foot planner owns the floor.
(function(root){
  "use strict";
  const gaitAPI=root.DeskNaturalGait||(typeof require==="function"?require("./natural-gait.js"):null);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};

  // The desk faces +Z. Only trust ball pivots on the compiler's direct
  // foot chain. Unknown shoes keep the conservative ankle-only arc.
  function soles(j){
    const pair=["Left","Right"].map((side,i)=>{
      const key=i?"l":"r",foot=j["src_foot_"+key],toe=j["src_ball_"+key];
      if(!foot || !toe || foot.parent!==j[side+"Foot"] || toe.parent!==foot)return null;
      const depth=-foot.position.y-toe.position.y, reach=foot.position.z+toe.position.z;
      if(!(depth>.045 && depth<.145 && reach>.07 && reach<.18))return null;
      return {depth,reach};
    });
    return pair.every(Boolean)?pair:null;
  }

  // Rotate about the ball on departure and the heel on approach. Move
  // the ankle target BEFORE leg IK, so the knee follows the whole arc.
  function rollFoot(foot,sole,t,distance,speed=1,game=0,roll=null,swinging=true) {
    const scale=ease((distance-.055)/.35);
    roll ||= gaitAPI.footRoll({isSwinging:swinging,progress:t,speed});
    const pitch=roll.anklePitch;
    const toe=roll.ballPitch;
    const front=pitch>=0;
    const depth=front?sole.depth:.151, reach=front?sole.reach:-.07;
    const sin=Math.sin(pitch), cos=Math.cos(pitch);
    const shift=reach*(1-cos)+depth*sin;
    // Allow for the toe beyond the ball as its counter-rotation relaxes.
    const tip=.085*Math.max(0,Math.sin(pitch+toe));
    const rise=reach*sin-depth*(1-cos)+tip;
    const air=roll.liftNorm;
    foot.pitch=pitch;
    foot.toe=toe;
    foot.z+=shift*Math.cos(foot.yaw);
    foot.x+=shift*Math.sin(foot.yaw);
    let lift=air*(.032+.015*scale);
    if(swinging && game>0 && cycles?.clearance && t>0 && t<1){
      const x=t*31,i=Math.floor(x),f=x-i,side=foot.side<0?0:1;
      const read=a=>.0001*(a[side][i]*(1-f)+a[side][i+1]*f);
      const fast=clamp((speed-1.25)/.92);
      const measured=read(cycles.clearance.walk)*(1-fast)+read(cycles.clearance.run)*fast;
      // Scale the source ankle excursion to the normalized leg. Ankle
      // travel already includes the height contributed by shoe roll.
      const target=Math.min(.168,measured*.34)*ease(t/.12)*ease((1-t)/.12);
      lift+=clamp(game)*scale*(Math.max(.42*lift,target-Math.max(0,rise))-lift);
    }
    return Math.max(0,rise)+lift;
  }
  // The station state machine tests a radius, but the shoe needs a target
  // *inside* that radius. Solve d = v²/(2a) + v dt/2 for the step speed.
  // The half-step accounts for integration before the next steering sample.
  function approach(distance,radius,dt){
    const travel=Math.max(0,distance-Math.max(0,radius-Math.min(.001,.25*dt*dt)));
    const half=1.5*dt;
    return {travel,speed:Math.sqrt(6*travel+half*half)-half};
  }

  // At the start there was no preceding stance to lift the heel. A planted
  // foot also cannot have a heel strike unless it actually just landed.
  function joinRoll(roll,previous,dt,t,swinging,landed){
    if(swinging)roll.liftNorm*=ease(t/.13);
    if(!swinging&&!landed&&roll.phase==="rolldown"){
      roll.anklePitch=0;
      roll.ballPitch=0;
    }
    const pitch=previous?.pitch||0,toe=previous?.toe||0;
    const dp=roll.anklePitch-pitch,dq=roll.ballPitch-toe;
    // A shared scale retains the toe counter-rotation through interruptions.
    const ratio=dt>0?Math.max(1,Math.abs(dp)/(5*dt),Math.abs(dq)/(5.5*dt)):Infinity;
    roll.anklePitch=pitch+dp/ratio;
    roll.ballPitch=toe+dq/ratio;
    return roll;
  }

  function install(data){
    const limits=[750,700,4400,2500,4600,2400,8500,5800,8500,5800,3600,3600,2500,2500];
    const valid=a=>Array.isArray(a)&&a.length===14&&a.every((track,i)=>
      Array.isArray(track)&&track.length===32&&track.every(v=>Number.isInteger(v)&&Math.abs(v)<=limits[i]));
    if(!valid(data?.walk)||!valid(data?.run))return false;
    if(data.clearance!==undefined){
      for(const key of ["walk","run"]){
        const pair=data.clearance?.[key];
        if(!Array.isArray(pair)||pair.length!==2||!pair.every(a=>
          Array.isArray(a)&&a.length===32&&a[0]===0&&a[31]===0&&
          a.every(v=>Number.isInteger(v)&&v>=0&&v<=8500)))return false;
      }
    }
    if(data.transitions!==undefined){
      for(const name of ["stop","left","right"]){
        const take=data.transitions?.[name];
        if(!Number.isFinite(take?.seconds)||take.seconds<.25||take.seconds>2||
           !valid(take.tracks)||!take.tracks.every(a=>a[0]===0&&a[31]===0))return false;
      }
    }
    cycles=data;
    return true;
  }
  let cycles=null;
  // Stop and turn can overlap at a station. Sample each one-shot once,
  // in seconds, independently of the looping support-foot phase.
  function accents(){
    let priorYaw,priorSpeed=0,turn=0,armed=false;
    const active=[];
    return (s,agent,dt,enabled)=>{
      const yaw=agent.root?.rotation.y??0,speed=agent.strideSpeed;
      const diff=yaw-(priorYaw??yaw),delta=Math.atan2(Math.sin(diff),Math.cos(diff));
      priorYaw=yaw;
      s.accent="";
      if(!enabled||!cycles?.transitions){
        priorSpeed=0;armed=false;turn=0;active.length=0;
        return;
      }
      const play=(name,gain)=>{
        const take=cycles.transitions[name];
        active.push({name,take,gain,time:0});
      };
      if(speed>.8)armed=true;
      if(armed && speed<.58 && speed<priorSpeed){
        armed=false;
        if(!active.some(t=>t.name==="stop"))play("stop",.48);
      }
      priorSpeed=speed;
      // Integrate signed heading change. A small path correction or a
      // crossing of +/- pi must never fire a full pivot.
      if(speed>.85||Math.abs(delta)<dt*.45)turn=0;
      else turn=(turn*delta<0?0:turn)+delta;
      if(Math.abs(turn)>.36&&!active.some(t=>t.name!=="stop")){
        play(turn>0?"left":"right",.44);
        turn=0;
      }
      for(let n=active.length-1;n>=0;n--){
        const t=active[n];
        t.time+=dt;
        const u=t.time/t.take.seconds;
        if(u>=1){active.splice(n,1);continue;}
        s.accent=s.accent?s.accent+" + "+t.name:t.name;
        const k=31*u,i=Math.floor(k),f=k-i;
        const w=t.gain*s.game*(1-.82*ease(speed/1.1))*ease(u/.12)*ease((1-u)/.26);
        for(let j=0;j<14;j++){
          const a=t.take.tracks[j];
          s.values[j]+=w*.0001*(a[i]*(1-f)+a[i+1]*f);
        }
      }
    };
  }
  function bind(id){
    const accent=accents(),phase=gaitAPI.createContinuousPhase();
    const offset={ruby:1.3,diamond:0,amethyst:3.4,emerald:5.2}[id]||0;
    const s={clock:offset,pose:0,walk:0,phase:0,style:1,game:0,values:new Float32Array(14)};
    s.step=(dt,agent,reduced)=>{
      const {gait,relay,state,strideSpeed:speed}=agent;
      const active=agent.operator?.local&&!reduced;
      const free=active&&state!=="reach"&&(!relay||relay.action==="approach");
      const blend=1-Math.exp(-dt*12);
      const target=agent.walkStyle==="cool"?0:agent.walkStyle==="brisk"?0.18:1;
      s.style+=(target-s.style)*blend;
      s.clock+=active?dt:0;
      const game=cycles&&agent.walkStyle==="game"?1:0;
      s.game+=((game||0)-s.game)*(free?blend:1);
      const step=gait.swing;
      const clock=phase.step(dt,{active:free,reduced,speed,isSwinging:!!step,
        swingSide:step?.foot.side,swingProgress:step?step.elapsed/step.duration:0});
      // A discontinuous change of support (teleport or explicit seek)
      // cannot spend several frames leaning onto the opposite leg.
      const goal=step?(step.foot.side>0?16:0)+16*clamp(step.elapsed/step.duration):clock.phase;
      const gap=Math.abs(goal-clock.phase);
      s.phase=gap>6&&gap<26?goal:clock.phase;
      s.walk=clock.walkWeight;
      s.pose+=((free&&!relay&&state==="idle"?1:0)-s.pose)*(1-Math.exp(-dt*6));
      if(!free)s.walk=s.pose=0;
      const fast=agent.walkStyle==="brisk"?1:clamp((speed-1.25)/.92);
      const curves=root.DeskStrides;
      const sample=a=>{
        const i=Math.floor(s.phase),w=s.phase-i;
        return ((1-w)*a[i%32]+w*a[(i+1)%32])*.0001;
      };
      for(let i=0;i<s.values.length;i++){
        let value=0;
        if(i<10&&s.game<.999){
          const slow=sample(curves.strut[i])*s.style+sample(curves.cool[i])*(1-s.style);
          value=(slow*(1-fast)+sample(curves.brisk[i])*fast)*(1-s.game);
        }
        if(cycles&&s.game>.001){
          const gaitValue=sample(cycles.walk[i])*(1-fast)+sample(cycles.run[i])*fast;
          value+=gaitValue*s.game;
        }
        s.values[i]=value*s.walk;
      }
      accent(s,agent,dt,free&&game);
      const v=s.values;
      // Rest on one leg, then slowly transfer support. Keep the gaze level.
      const settle=s.pose*Math.tanh(2.2*Math.sin(.67*s.clock+1));
      s.side=settle;
      s.shift=v[0]*.77+.048*settle;
      s.lift=v[1]*.6;
      s.twist=v[2]+.135*settle;
      s.roll=v[3]*.7+.092*settle;
      s.chestYaw=v[4]-.13*settle;
      s.chestRoll=v[5]-.064*settle;
      s.tilt=.043*settle+.025*s.pose*Math.sin(s.clock*1.37);
      s.wave=gaitAPI.spineWave({phase:s.phase,pelvisYaw:s.twist,pelvisRoll:s.roll,chestYaw:s.chestYaw,
        chestRoll:s.chestRoll,speed,stance:s.side,walkWeight:s.walk,reduced:!free});
      return s;
    };
    return s;
  }
  root.DeskStride={bind,install,soles,rollFoot,approach,joinRoll};
})(globalThis);
