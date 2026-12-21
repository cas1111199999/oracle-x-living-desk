// The control rig is reset by sync() every step. Add deltas only to that fresh pose.
(function(root){
  const names=["Spine","Head","LeftUpperArm","RightUpperArm","LeftForearm","RightForearm"];
  function bind(clip,joint) {
    if(!clip)return null;
    const {rate,frames,tracks}=clip;
    if(!(rate>=1&&rate<=120&&Number.isInteger(frames)&&frames>=2&&frames<=2400)||
       !names.every(n=>joint[n]&&tracks?.[n]?.length===4*frames&&
         tracks[n].every(v=>Number.isInteger(v)&&Math.abs(v)<=32767)))return null;
    const Q=root.BABYLON.Quaternion;
    const q=Q.Identity(),r=Q.Identity(),delta=Q.Identity(),zero=Q.Identity();
    let t=0,weight=0;
    function read(a,i,out){
      return out.set(a[i],a[i+1],a[i+2],a[i+3]).normalize();
    }
    return function sample(dt,agent,reduced) {
      // Transfer and station IK get the whole upper body immediately.
      if(reduced||agent.relay||agent.state==="reach"){weight=0;return;}
      const idle=agent.state==="idle"&&!agent.relayPending;
      weight+=((idle?1:0)-weight)*(1-Math.exp(-(idle?4:13)*dt));
      if(weight<.001)return;
      t=(t+rate*dt)%frames;
      const i=Math.floor(t),next=(i+1)%frames;
      // Ease through a common neutral pose across a potentially open loop.
      const fade=Math.min(1,(frames-t)/Math.max(1,rate*.16));
      for(const name of names){
        const a=tracks[name],pose=joint[name].rotationQuaternion;
        if(!pose)continue;
        Q.SlerpToRef(read(a,i*4,q),read(a,next*4,r),t-i,delta);
        Q.SlerpToRef(zero,delta,weight*fade,q);
        q.multiplyToRef(pose,pose);
      }
    };
  }
  root.DeskIdle={bind};
})(globalThis);
