// Run only in a disposable test page, after loading a local wardrobe entry.
// Measure actual Babylon joint positions, independently of the planner targets.
module.exports=function arrivalProbe(){
  const {agents}=probe.args||probe;
  const a=agents.find(x=>x.operator.local),op=a.operator,V=BABYLON.Vector3;
  if(!op.local||a.relay||a.stageMark)throw Error("Expected an unassigned local rig");
  const feet=[op.joint.LeftFoot,op.joint.RightFoot];
  const stops=[new V(-1,0,14.25),new V(1.65,0,14.25),new V(1.65,0,16.25)];
  const reports=[];
  for(const hz of [20,30,60,120]){
    const dt=1/hz;
    a.root.position.set(-1,0,10);
    a.root.rotation.y=0;
    a.gait=new a.gait.constructor(a.root.position,0);
    a.motion=DeskStride.bind(a.id);
    a.state="idle";a.stateTimer=30;a.strideSpeed=0;
    let hold=0,leg=0,back=0,braking=0,ankleError=0,peakSpeed=0;
    const last=feet.map(()=>V.Zero());
    for(let i=-hz;i<hz*11;i++){
      if(i>=0&&a.state==="idle"&&leg<stops.length&&hold++>=(leg ? .5 : .133)*hz){
        a.state="depart";a.stateTimer=30;a.exitPos=stops[leg++];hold=0;
      }
      const speed=a.strideSpeed;
      a.update(dt,[a]);
      op.expression.step(dt,false);
      peakSpeed=Math.max(peakSpeed,a.strideSpeed);
      braking=Math.max(braking,(speed-a.strideSpeed)*hz);
      const yaw=a.root.rotation.y;
      feet.forEach((node,k)=>{
        node.computeWorldMatrix(true);
        const p=node.getAbsolutePosition(),prev=last[k],target=a.gait.feet[k].pose;
        ankleError=Math.max(ankleError,Math.hypot(p.x-target.x,p.y-target.y-.069,p.z-target.z));
        if(i>=0)back=Math.max(back,(prev.x-p.x)*Math.sin(yaw)+(prev.z-p.z)*Math.cos(yaw));
        prev.copyFrom(p);
      });
    }
    const distance=V.Distance(a.root.position,stops[2]);
    const row={hz,back,braking,ankleError,peakSpeed,distance};
    if(!(leg===3&&a.state==="idle"&&distance<.16&&distance>.15&&peakSpeed>1&&
      braking<6.1&&back*hz<.20&&ankleError<.0001))throw Error("Arrival failed "+JSON.stringify(row));
    reports.push(row);
  }
  return reports;
};
