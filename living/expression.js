// Secondary motion for the compiled wardrobe. All positions are in meters.
(function(root) {
  const {Quaternion:Q,Vector3:V}=BABYLON;
  const clamp=(x,m)=>Math.max(-m,Math.min(m,x));
  // Palm center is distal to the bone pivot. The signal rests above its surface.
  const socket=new V(-.096,-.032,-.004);
  const twist=Q.RotationYawPitchRoll(Math.PI/2,0,0);
  function bind(agent,j) {
    const native=!!j.src_pelvis;
    if(!native && (!j.RightCurl || !j.HairFall))return null;
    const eyes=[], hands=[];
    for(const side of ['Left','Right']) {
      if(native){
        const key=side==="Left"?"r":"l";
        const digits=[];
        for(const digit of ["index","middle","ring","pinky"])for(const link of ["01","02","03"]){
          const bone=j["src_"+digit+"_"+link+"_"+key];if(bone)digits.push(bone);
        }
        hands.push({digits,thumb:j["src_thumb_02_"+key],sign:side==="Left"?-1:1});
        const eye=j["src_"+key+"_eye_ball"],lid=j["src_"+key+"_eye_blink"];
        if(eye)eyes.push({eye,lid,home:lid?.position.y});
        continue;
      }
      if(j[side+'Eye'])eyes.push({eye:j[side+'Eye'],lid:j[side+'Lid']});
      hands.push({base:j[side+'Curl'],tip:j[side+'Tips'],thumb:j[side+'Thumb'],sign:side==='Left'?-1:1});
    }
    let yaw=agent.root.rotation.y, speed=0,turn=0, tail=0,velocity=0,drag=0,dragRate=0;
    let grip=.15, blink=1.2+Math.random()*3,eyeX=0,eyeY=0;
    const inverse=new BABYLON.Matrix(), v=V.Zero();
    const spin=(bone,y,x,z)=>Q.RotationYawPitchRollToRef(y,x,z,bone.rotationQuaternion ||= Q.Identity());
    function step(dt,reduced) {
      const r=agent.relay||agent.visualReach, current=agent.root.rotation.y;
      const fast=1-Math.exp(-20*dt);
      const d=current-yaw;
      turn+=fast*(clamp(Math.atan2(Math.sin(d),Math.cos(d))/Math.max(.001,dt),5)-turn);
      yaw=current;
      const accel=clamp((agent.strideSpeed-speed)/Math.max(.001,dt),5);
      speed=agent.strideSpeed;
      // Damped springs get a bounded impulse on braking and catch recoil.
      const tug=(r?.recoil||0);
      const wind=clamp(.11*speed+.018*accel+.10*tug,.29);
      velocity+=dt*(96*(wind-tail)-15*velocity);
      tail=clamp(tail+velocity*dt,.30);
      dragRate+=dt*(85*(.034*turn-drag)-13*dragRate);
      drag=clamp(drag+dragRate*dt,.24);
      if(reduced)tail=drag=turn=velocity=dragRate=0;
      if(j.HairFall)spin(j.HairFall,-drag,tail,.4*drag);
      if(j.Hem)spin(j.Hem,-.52*drag,.62*tail,.33*drag);
      const want=!r ? .14 : r.grip??0;
      grip+=fast*(want-grip);
      if(reduced)grip=0;
      for(const h of hands) {
        const f=h.sign===1 ? grip : reduced ? 0 : r?.action==='inspect' ? .04 : .13;
        if(h.digits){
          for(const digit of h.digits)spin(digit,0,0,-h.sign*.32*f);
          if(h.thumb)spin(h.thumb,0,.25*f,-h.sign*.12*f);
          continue;
        }
        spin(h.base,0,0,-h.sign*.4*f);
        spin(h.tip,0,0,-h.sign*.53*f);
        spin(h.thumb,-h.sign*.28*f,.26*f,0);
      }
      if(!eyes.length)return;
      const focus=r?.focus;
      let x=0,y=0;
      if(focus&&!reduced){
        j.Head.computeWorldMatrix(true).invertToRef(inverse);
        V.TransformCoordinatesToRef(focus,inverse,v);
        x=clamp(Math.atan2(v.x,Math.max(.04,v.z)),.26);
        y=clamp(-Math.atan2(v.y-.045,Math.max(.04,Math.hypot(v.x,v.z))),.21);
      }
      eyeX+=fast*(x-eyeX);eyeY+=fast*(y-eyeY);
      if(!reduced)blink-=dt;
      if(blink<-.2)blink=2.4+Math.random()*3.1;
      const close=reduced||r?.action==='flight'||r?.action==='absorb' ? 0 :
          Math.max(0,1-Math.abs(blink)/.114);
      for(const {eye,lid,home} of eyes){
        spin(eye,eyeX,eyeY,0);
        if(native){if(lid)lid.position.y=home-.009*close;}
        else lid.scaling.y=1-.92*close;
      }
    }
    return {step,socket,twist};
  }
  root.DeskExpression={bind};
})(globalThis);
