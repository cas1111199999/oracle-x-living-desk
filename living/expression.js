// Secondary motion for the compiled wardrobe. All positions are in meters.
(function(root) {
  const {Quaternion:Q,Vector3:V}=BABYLON;
  const clamp=(x,m)=>Math.max(-m,Math.min(m,x));
  // Palm center is distal to the bone pivot. The signal rests above its surface.
  const fallback=new V(-.096,-.032,-.004);
  const twist=Q.RotationYawPitchRoll(Math.PI/2,0,0);
  function bind(agent,j) {
    const native=!!j.src_pelvis;
    if(!native && (!j.RightCurl || !j.HairFall))return null;
    // The control pivot on extended rigs is downstream of the weighted wrist.
    // Solve against the same two source landmarks that we measure after IK.
    let socket=fallback,measure=null;
    const wrist=j.src_hand_l,knuckle=j.src_middle_01_l;
    if(native&&wrist&&knuckle){
      const offset=new V(-.086,0,0),center=V.Zero(),normal=V.Zero(),inverse=new BABYLON.Matrix();
      const sample=()=>{
        wrist.computeWorldMatrix(true);
        knuckle.computeWorldMatrix(true);
        V.LerpToRef(wrist.getAbsolutePosition(),knuckle.getAbsolutePosition(),.78,center);
        // Palm thickness plus half the hologram and its outline.
        V.TransformNormalToRef(offset,wrist.getWorldMatrix(),normal);
        return center.add(normal);
      };
      j.RightHand.computeWorldMatrix(true).invertToRef(inverse);
      const local=V.TransformCoordinates(sample(),inverse);
      if(V.Distance(local,fallback)<.075){socket=local;measure=sample;}
    }
    const eyes=[], hands=[];
    const hair=Object.entries(j).filter(([name])=>/^src_(?:M_)?Hair_(?:Root_|Back_)/i.test(name))
      .map(([,node])=>node).filter(n=>!/^src_.*Hair/i.test(n.parent?.name||''));
    const identity=Q.Identity();
    const part=(bone,q,amount)=>{
      if(bone&&q)Q.SlerpToRef(identity,q,amount,bone.rotationQuaternion ||= Q.Identity());
    };
    const spine=[1,2,3,4,5].map(i=>j["src_spine_0"+i]);
    const neck=[j.src_neck_01,j.src_neck_02];
    const down=new V(0,-1,0),axis=V.Zero();
    for(const side of ['Left','Right']) {
      if(native){
        const key=side==="Left"?"r":"l";
        const digits=[];
        for(const digit of ["index","middle","ring","pinky"])for(const link of ["01","02","03"]){
          const bone=j["src_"+digit+"_"+link+"_"+key];if(bone)digits.push({bone,gain:({index:.82,middle:.93,ring:1.05,pinky:1.14})[digit]*
            ({"01":.33,"02":.48,"03":.29})[link]});
        }
        const twists=[1,2,3].map(i=>j["src_lowerarm_twist_0"+i+"_"+key]);
        hands.push({digits,twists,clavicle:j["src_clavicle_"+key],upper:j[side+"UpperArm"],
          hand:j[side+"Hand"],thumb:j["src_thumb_02_"+key],sign:side==="Left"?-1:1});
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
      if(native){
        // Spine is already parented to the full chest driver. Cancel the
        // excess at its base, then restore the rotation along the chain.
        if(spine.every(Boolean))for(let i=0;i<5;i++)part(spine[i],j.Spine.rotationQuaternion,
          reduced?0:[-.82,.19,.23,.23,.17][i]);
        for(const bone of neck)part(bone,j.Head.rotationQuaternion,reduced?0:.32);
        for(const bone of hair)spin(bone,-.45*drag,.51*tail,.31*drag);
      }
      const want=!r ? .25 : r.grip??0;
      grip+=fast*(want-grip);
      if(reduced)grip=0;
      for(const h of hands) {
        const f=h.sign===1 ? grip : reduced ? 0 : r?.action==='inspect' ? .04 : .13;
        if(h.digits){
          // Curl around the palm, with a softer index and stronger ulnar grip.
          for(const {bone,gain} of h.digits)spin(bone,0,0,-h.sign*gain*f);
          down.rotateByQuaternionToRef(h.upper.rotationQuaternion,axis);
          const raise=reduced?0:Math.max(0,axis.y+.94);
          if(h.clavicle)spin(h.clavicle,-h.sign*axis.z*raise*.12,0,h.sign*raise*.095);
          // Swing/twist decomposition about the normalized forearm (-Y).
          // The three helpers are siblings, distal first, not a serial chain.
          const q=h.hand.rotationQuaternion;
          const angle=reduced||Math.hypot(q.y,q.w)<1e-5?0:
            clamp(2*Math.atan2(q.w<0?-q.y:q.y,Math.abs(q.w)),1.45);
          for(let i=0;i<3;i++)if(h.twists[i])spin(h.twists[i],angle*(3-i)*.25,0,0);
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
    return {step,socket,twist,measure};
  }
  root.DeskExpression={bind};
})(globalThis);
