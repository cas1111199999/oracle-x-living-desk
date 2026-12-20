// Motion capture supplies weight transfer and arm timing. The foot planner owns the floor.
(function(root){
  "use strict";
  const clamp=x=>Math.max(0,Math.min(1,x));
  function bind(id){
    const offset={ruby:1.3,diamond:0,amethyst:3.4,emerald:5.2}[id]||0;
    const s={clock:offset,pose:0,walk:0,phase:0,style:1,values:new Float32Array(10)};
    s.step=(dt,agent,reduced)=>{
      const {gait,relay,state,strideSpeed:speed}=agent;
      const active=agent.operator?.local&&!reduced;
      const free=active&&state!=="reach"&&(!relay||relay.action==="approach");
      const blend=1-Math.exp(-dt*12);
      const target=agent.walkStyle==="cool"?0:agent.walkStyle==="brisk"?0.18:1;
      s.style+=(target-s.style)*blend;
      s.clock+=active?dt:0;
      const step=gait.swing;
      if(step)s.phase=(step.foot.side>0?16:0)+16*clamp(step.elapsed/step.duration);
      else s.phase=gait.next===1?16:0;
      s.walk+=((free?clamp((speed-.08)/.67):0)-s.walk)*blend;
      s.pose+=((free&&!relay&&state==="idle"?1:0)-s.pose)*(1-Math.exp(-dt*6));
      if(!free)s.walk=s.pose=0;
      const fast=agent.walkStyle==="brisk"?1:clamp((speed-1.25)/.92);
      const curves=root.DeskStrides;
      const sample=a=>{
        const i=Math.floor(s.phase),w=s.phase-i;
        return ((1-w)*a[i%32]+w*a[(i+1)%32])*.0001;
      };
      for(let i=0;i<10;i++){
        const slow=sample(curves.strut[i])*s.style+sample(curves.cool[i])*(1-s.style);
        s.values[i]=(slow*(1-fast)+sample(curves.brisk[i])*fast)*s.walk;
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
  root.DeskStride={bind};
})(globalThis);
