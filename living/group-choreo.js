(function(root){
  "use strict";
  function bounds(agents){
    const points=agents.map(a=>a.root?.position||a.position);
    const axis=k=>(Math.max(...points.map(p=>p[k]))+Math.min(...points.map(p=>p[k])))/2;
    const x=axis("x"),z=axis("z");
    return {x,y:.98,z,radius:Math.max(...points.map(p=>Math.hypot(p.x-x,p.z-z)))+1.12};
  }
  function clock(groups,frames=180){
    let time=0;
    for(const g of groups){g.start(false);g.pause();}
    return {step(dt){
      time=Math.min(frames,time+dt*60);
      for(const g of groups)g.goToFrame(g.from+(g.to-g.from)*time/frames);
      return time;
    },get masterFrame(){return time;},dispose(){for(const g of groups){g.stop();g.dispose();}}};
  }
  function stageAnchor(B,scene,participants){
    const anchor=new B.TransformNode("StageAnchor",scene);
    const marks=participants.map((a,i)=>{
      const pair=i>>1,side=i%2?1:-1;
      const point=new B.Vector3(.435*side,0,participants.length>2?(pair?.56:-.56):0);
      return {goal:B.Vector3.TransformCoordinates(point,anchor.computeWorldMatrix(true)),yaw:-side*Math.PI/2};
    });
    return {anchor,marks};
  }
  function create({scene,agents,solve,feedback}){
    const B=BABYLON,V=B.Vector3;
    let members=[],stage=null,sync=null,wait=0;
    function stop(){
      for(const a of members){a.stageCue=a.stageMark=a.stageContact=null;}
      members=[];sync?.dispose();sync=null;stage?.anchor.dispose();stage=null;
    }
    function start(count){
      stop();
      if(!Number.isInteger(count)||count<2||count>4)return false;
      members=agents.slice(0,count).sort((a,b)=>a.root.position.z-b.root.position.z);
      for(let i=0;i+1<count;i+=2)if(members[i].root.position.x>members[i+1].root.position.x)
        [members[i],members[i+1]]=[members[i+1],members[i]];
      stage=stageAnchor(B,scene,members);
      members.forEach((a,i)=>{a.stageCue="approach";a.stageMark=stage.marks[i];});
      wait=0;feedback("Moving to stage marks");return true;
    }
    function makeGroup(a){
      const group=new B.AnimationGroup("Stage "+a.id,scene),arm=a.operator.joint.LeftUpperArm;
      const anim=new B.Animation("acknowledge","rotationQuaternion",60,B.Animation.ANIMATIONTYPE_QUATERNION);
      anim.setKeys([0,40,70,130,180].map((frame,i)=>({frame,
        value:B.Quaternion.RotationYawPitchRoll(0,-[.12,1.05,.7,1.05,.12][i],-.29)})));
      group.addTargetedAnimation(anim,arm);group.mask=new B.AnimationGroupMask([arm.name]);
      return group;
    }
    function step(dt){
      if(!stage)return;
      if(members.some(a=>a.relay||a.relayPending||a.pendingLook||a.loading||a.pendingStation)){
        stop();feedback("Stage released for desk task");return;
      }
      if(!sync){
        wait+=dt;
        if(wait>18){stop();feedback("Stage marks unavailable");return;}
        if(!members.every(a=>a.state==="idle"&&V.Distance(a.root.position,a.stageMark.goal)<.055&&
          Math.cos(a.root.rotation.y-a.stageMark.yaw)>.998))return;
        sync=clock(members.map(makeGroup));
        for(const a of members)a.stageCue="paired";
      }
      const f=sync.step(dt),u=Math.min(1,f/42,(180-f)/42),weight=u*u*(3-2*u);
      let error=0;
      for(let i=0;i+1<members.length;i+=2){
        const pair=members.slice(i,i+2),p=V.Center(pair[0].root.position,pair[1].root.position);
        p.y=Math.min(...pair.map(a=>{
          const shoulder=a.operator.joint.RightUpperArm;shoulder.computeWorldMatrix(true);
          return shoulder.getAbsolutePosition().y;
        }))-.065;
        for(const a of pair){
          a.stageContact ||= {pitch:0,yawHead:0};
          const actual=DeskPose.perform(a,p,weight,p,dt,solve);
          error=Math.max(error,V.Distance(actual,p));
        }
      }
      if(weight===1)feedback(error<=.035?"Palms aligned":"Outside reach · no contact");
      if(f>=180){stop();feedback("Sequence finished");}
    }
    return {start,stop,step,get frame(){return sync?.masterFrame||0;}};
  }
  root.DeskChoreo={bounds,clock,stageAnchor,create};
})(globalThis);
