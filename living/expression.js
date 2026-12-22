// Secondary motion for the compiled wardrobe. All positions are in meters.
(function(root) {
  const {Quaternion:Q,Vector3:V}=BABYLON;
  const clamp=(x,m)=>Math.max(-m,Math.min(m,x));
  // Palm center is distal to the bone pivot. The signal rests above its surface.
  const fallback=new V(-.096,-.032,-.004);
  const twist=Q.RotationYawPitchRoll(Math.PI/2,0,0);
  // In extended.1 the control is at the palm, 65 mm past the weighted
  // wrist. Move the pivot up the forearm without moving any weighted joint
  // in the neutral pose. Never reinterpret an unknown hierarchy or profile.
  function alignWrist(hand,wrist,forearm) {
    if(!hand || !wrist || !forearm || wrist.parent!==hand || hand.parent!==forearm ||
       hand.getChildren().length!==1 || !hand.scaling.equalsToFloats(1,1,1))return;
    const pivot=wrist.position;
    if(V.DistanceSquared(pivot,new V(0,.065,0))>1e-10 ||
       V.DistanceSquared(hand.position,new V(0,-.328,0))>1e-10)return;
    hand.position.addInPlace(pivot);
    pivot.setAll(0);
  }
  function bind(agent,j,asset) {
    const face=DeskPhysiology.bind(agent,j,asset);
    const native=!!j.src_pelvis;
    const basic=!native&&(!j.RightCurl||!j.HairFall);
    // Calibrate in the original control frame before changing the pivot.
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
      if(V.Distance(local,fallback)<.075){
        const original=j.RightHand.position.clone();
        alignWrist(j.RightHand,wrist,j.RightForearm);
        alignWrist(j.LeftHand,j.src_hand_r,j.LeftForearm);
        socket=local.addInPlace(original.subtract(j.RightHand.position));
        measure=sample;
      }
    }
    const eyes=[], hands=[];
    // Only rotate linked accessory nodes with an identity bind. Each
    // level receives a slower response, shared by branches at that depth.
    const secondary=DeskNaturalGait.createSecondarySolver(j);
    const chains=[];
    const category=n=>/^src_(?:M_)?Hair_/i.test(n)?"hair":
      /^src_(?:[LR]_)?(?:Ribbon|Cloth|Sash|Skirt|Cape)_/i.test(n)?"fabric":null;
    const layers=new Map();
    for(const [name,node] of Object.entries(j)){
      const kind=category(name);
      if(!kind||!native||!node||Math.abs(node.rotationQuaternion?.w??1)<.99999)continue;
      let depth=0,p=node.parent;
      while(p&&depth<8&&category(p.name)===kind){depth++;p=p.parent;}
      if(!depth||depth===8)continue;
      const key=kind+depth;
      if(!layers.has(key)){
        const rate=(kind==="hair"?18:14)/(1+depth*.19);
        layers.set(key,{bones:[],forward:DeskPresence.spring(rate),side:DeskPresence.spring(rate),
          gain:(kind==="hair"?.18:.14)/(1+.23*depth)});
      }
      layers.get(key).bones.push(node);
    }
    chains.push(...layers.values());
    const contact=native?DeskSecondaryContact.bind(j,chains):null;
    const identity=Q.Identity();
    const part=(bone,q,amount)=>{
      if(bone&&q)Q.SlerpToRef(identity,q,amount,bone.rotationQuaternion ||= Q.Identity());
    };
    // Roll helpers on this rig are siblings. Remove proximal axial
    // twist in proportion to the remaining distance to the next joint.
    const rolls=[];
    function rollChain(driver,child,name,key){
      const base=j["src_"+name+"_"+key];
      if(!driver||!child||!base||base.parent!==driver||child.parent!==driver)return;
      const length=-child.position.y;
      if(length<.12 || Math.hypot(child.position.x,child.position.z)>.001)return;
      const helpers=[];
      for(let i=1;i<=3;i++){
        const node=j["src_"+name+"_twist_0"+i+"_"+key];
        if(!node||node.parent!==base||Math.hypot(node.position.x,node.position.z)>.003)return;
        const t=-node.position.y/length;
        if(!(t>.05&&t<.95))return;
        helpers.push({node,weight:1-t});
      }
      rolls.push({driver,helpers});
    }
    const spine=[1,2,3,4,5].map(i=>j["src_spine_0"+i]);
    const neck=[j.src_neck_01,j.src_neck_02];
    const down=new V(0,-1,0),axis=V.Zero();
    for(const side of ['Left','Right']) {
      if(native){
        const key=side==="Left"?"r":"l";
        rollChain(j[side+"UpperArm"],j[side+"Forearm"],"upperarm",key);
        rollChain(j[side+"Thigh"],j[side+"Shin"],"thigh",key);
        const digits=[];
        for(const digit of ["index","middle","ring","pinky"])for(const link of ["01","02","03"]){
          const bone=j["src_"+digit+"_"+link+"_"+key];if(bone)digits.push({bone,gain:({index:.82,middle:.93,ring:1.05,pinky:1.14})[digit]*
            ({"01":.33,"02":.48,"03":.29})[link]});
        }
        const twists=[1,2,3].map(i=>j["src_lowerarm_twist_0"+i+"_"+key]);
        hands.push({digits,twists,clavicle:j["src_clavicle_"+key],upper:j[side+"UpperArm"],
          hand:j[side+"Hand"],thumb:j["src_thumb_02_"+key],sign:side==="Left"?-1:1});
        const eye=j["src_"+key+"_eye_ball"],lid=j["src_"+key+"_eye_blink"];
        if(eye){
          const lower=j["src_"+key+"_eye_lower"],brow=j["src_"+key+"_brow"];
          eyes.push({eye,lid,lower,brow,top:lid?.position.clone(),bottom:lower?.position.clone(),rest:brow?.position.y});
        }
        continue;
      }
      if(j[side+'Eye'])eyes.push({eye:j[side+'Eye'],lid:j[side+'Lid']});
      if(!basic)hands.push({base:j[side+'Curl'],tip:j[side+'Tips'],thumb:j[side+'Thumb'],sign:side==='Left'?-1:1});
    }
    const gaze=DeskPresence.eyes(agent.id),recover=DeskPresence.recovery(j,Q);
    const trailing=DeskPresence.spring(11),lateral=DeskPresence.spring(10);
    let yaw=agent.root.rotation.y,speed=0,turn=0,grip=.15;
    const inverse=new BABYLON.Matrix(), v=V.Zero();
    // Calibrate the sightline from the two real linked eye pivots. Different
    // costumes can be several centimetres apart even under the same driver.
    const origin=V.Zero();
    if(eyes.length){
      j.Head.computeWorldMatrix(true).invertToRef(inverse);
      for(const {eye} of eyes){
        eye.computeWorldMatrix(true);
        V.TransformCoordinatesToRef(eye.getAbsolutePosition(),inverse,v);
        origin.addInPlace(v);
      }
      origin.scaleInPlace(1/eyes.length);
    }
    const spin=(bone,y,x,z)=>Q.RotationYawPitchRollToRef(y,x,z,bone.rotationQuaternion ||= Q.Identity());
    function step(dt,reduced) {
      const r=agent.relay||agent.visualReach||agent.stageContact, current=agent.root.rotation.y;
      const fast=1-Math.exp(-20*dt);
      const d=current-yaw;
      turn+=fast*(clamp(Math.atan2(Math.sin(d),Math.cos(d))/Math.max(.001,dt),5)-turn);
      yaw=current;
      const accel=clamp((agent.strideSpeed-speed)/Math.max(.001,dt),5);
      speed=agent.strideSpeed;
      // Damped springs get a bounded impulse on braking and catch recoil.
      const tug=(r?.recoil||0);
      const wind=clamp(.11*speed+.018*accel+.10*tug,.29);
      if(reduced)turn=0;
      const tail=trailing(wind,dt,reduced),drag=lateral(.034*turn,dt,reduced);
      const action=r?.action||(r?"reach":agent.state);
      const locked=!!r&&action!=="return"||!!agent.stageContact;
      recover(dt,locked,reduced,locked?"lock:"+action:
        [action,agent.walkStyle,agent.motion?.accent,agent.clipKey,agent.stageCue].join("|"),true);
      for(const b of secondary.step(dt,{speed,yaw:current,pelvisY:agent.pelvis?.position.y,recoil:tug},reduced))
        spin(b.node,b.yaw,b.pitch,b.roll);
      if(j.HairFall)spin(j.HairFall,-drag,tail,.4*drag);
      if(j.Hem)spin(j.Hem,-.52*drag,.62*tail,.33*drag);
      if(native){
        // Spine is already parented to the full chest driver. Cancel the
        // excess at its base, then restore the rotation along the chain.
        if(spine.every(Boolean)){
          const wave=agent.motion?.wave;
          for(let i=0;i<5;i++){
            const seg=wave?.segments[i];
            if(!seg||r||reduced)part(spine[i],j.Spine.rotationQuaternion,reduced?0:[-.82,.19,.23,.23,.17][i]);
            else{
              spin(spine[i],seg.yaw,seg.pitch+(i===0?wave.pelvisPitch:0),seg.roll);
              if(!i)Q.Inverse(j.Spine.rotationQuaternion).multiplyToRef(spine[i].rotationQuaternion,spine[i].rotationQuaternion);
            }
          }
        }
        // The head is independently driven, so neck motion must not
        // change its world direction or the measured gaze.
        for(const bone of neck)part(bone,j.Head.rotationQuaternion,reduced?0:.32);
        for(const {driver,helpers} of rolls){
          const q=driver.rotationQuaternion;
          const angle=reduced||!q||Math.hypot(q.y,q.w)<1e-5?0:
            clamp(2*Math.atan2(q.w<0?-q.y:q.y,Math.abs(q.w)),1.15);
          for(const {node,weight} of helpers)spin(node,-angle*weight,0,0);
        }
        for(const layer of chains){
          const wave=layer.forward(wind,dt,reduced)*layer.gain;
          const sway=layer.side(.034*turn,dt,reduced)*layer.gain;
          for(const bone of layer.bones)spin(bone,-.88*sway,wave,.6*sway);
        }
        contact.step(dt,reduced);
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
          if(h.clavicle){
            const swing=reduced?0:clamp(axis.z,.75)*(agent.motion?.walk||0);
            spin(h.clavicle,-h.sign*(axis.z*raise*.12+swing*.22),0,
              h.sign*(raise*.095+Math.abs(swing)*.043));
          }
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
      const affect=!reduced&&!r&&agent.response;
      // Compiled extended rigs use identity joint rotations, +Z forward.
      if(native&&j.src_jaw)spin(j.src_jaw,0,.13*(affect?.mouth||0),0);
      if(!eyes.length){face(dt,reduced,affect,gaze);return;}
      const focus=r?.focus||agent.stageContact?.focus||agent.attention;
      let x=0,y=0;
      if(focus&&!reduced){
        j.Head.computeWorldMatrix(true).invertToRef(inverse);
        V.TransformCoordinatesToRef(focus,inverse,v);
        v.subtractInPlace(origin);
        x=clamp(Math.atan2(v.x,Math.max(.04,v.z)),.28);
        y=clamp(-Math.atan2(v.y,Math.max(.04,Math.hypot(v.x,v.z))),.225);
      }
      if(affect?.presenting&&Math.sin(agent.motion.clock*2.6)>.79){
        x=clamp(x+.105,.28);y=clamp(y+.065,.225);
      }
      gaze.step(dt,x,y,action,turn,reduced);
      const {close}=gaze;
      for(const {eye,lid,lower,brow,top,bottom,rest} of eyes){
        spin(eye,gaze.x,gaze.y,0);
        if(!native){if(lid)lid.scaling.y=1-.92*close;continue;}
        // Small arc over the eye surface. Each update starts from bind
        // coordinates so blinks never accumulate a permanent offset.
        const gap=top&&bottom?clamp(Math.max(.006,top.y-bottom.y),.015):.012;
        if(lid){
          lid.position.y=top.y-gap*(.78*close+.49*gaze.y*(1-close));
          lid.position.z=top.z+.0015*Math.sin(Math.PI*close)+.001*close;
        }
        if(lower){
          lower.position.y=bottom.y+gap*(.22*close-.24*gaze.y*(1-close))+(affect?.lid||0)*(1-close);
          lower.position.z=bottom.z+.001*close;
        }
        if(brow)brow.position.y=rest+.0019*gaze.brow+(affect?.brow||0)-.0005*close;
      }
      face(dt,reduced,affect,gaze);
    }
    return basic?{step}:{step,socket,twist,measure,gaze,contact};
  }
  root.DeskExpression={bind};
})(globalThis);
