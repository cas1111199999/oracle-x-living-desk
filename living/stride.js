// Motion capture supplies weight transfer and arm timing. The foot planner owns the floor.
(function(root){
  "use strict";
  const clamp=x=>Math.max(0,Math.min(1,x));
  function install(data){
    const limits=[750,700,4400,2500,4600,2400,8500,5800,8500,5800,3600,3600,2500,2500];
    const valid=a=>Array.isArray(a)&&a.length===14&&a.every((track,i)=>
      Array.isArray(track)&&track.length===32&&track.every(v=>Number.isInteger(v)&&Math.abs(v)<=limits[i]));
    if(!valid(data?.walk)||!valid(data?.run))return false;
    cycles=data;
    return true;
  }
  let cycles=null;
  function bind(id){
    const cycle=DeskNaturalGait.createContinuousPhase();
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
      const frame=cycle.step(dt,{speed,active:free,reduced,isSwinging:!!step,
        swingSide:step?.foot.side,swingProgress:step?step.elapsed/step.duration:0});
      s.phase=frame.phase;
      s.walk=frame.walkWeight;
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
      return s;
    };
    return s;
  }
  root.DeskStride={bind,install};
})(globalThis);
