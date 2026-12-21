// Overlay the existing walk cycle. Hips and feet stay with the desk foot planner.
(function (root) {
  "use strict";
  const {Vector3: V, Quaternion: Q} = BABYLON;
  const cap = (x,m) => Math.max(-m,Math.min(m,x));
  const bearing = (a,p) => Math.atan2(p.x-a.root.position.x,p.z-a.root.position.z);
  function nearby(a,lateral,y,forward) {
    const p = a.root.position, r = a.root.rotation.y;
    return new V(p.x+lateral*Math.cos(r)+forward*Math.sin(r),y,
      p.z-lateral*Math.sin(r)+forward*Math.cos(r));
  }
  function palm(a) {
    if(a.operator?.expression?.measure)return a.operator.expression.measure();
    const hand = a.operator?.joint.RightHand || a.hand;
    hand.computeWorldMatrix(true);
    const socket=a.operator?.expression?.socket;
    return socket ? V.TransformCoordinates(socket,hand.getWorldMatrix()) : hand.getAbsolutePosition().clone();
  }
  function perform(a,goal,weight,look,dt,solve,{lean=0,nod=0,gesture=0}={}) {
    const j = a.operator?.joint;
    const track = a.relay || a.visualReach || a.stageContact;
    const head = j?.Head || a.head;
    head.computeWorldMatrix(true);
    track.focus=look;
    const dir = look.subtract(head.getAbsolutePosition());
    const delta = Math.atan2(dir.x,dir.z)-a.root.rotation.y;
    const blend = 1-Math.exp(-13*dt);
    track.yawHead += (cap(Math.atan2(Math.sin(delta),Math.cos(delta)),.95)-track.yawHead)*blend;
    track.pitch += (cap(-Math.atan2(dir.y,Math.hypot(dir.x,dir.z)),.58)+nod-track.pitch)*blend;
    const rotation = (bone,y,x,z=0,w=1) => {
      const q = bone.rotationQuaternion ||= Q.Identity();
      Q.SlerpToRef(q,Q.RotationYawPitchRoll(y,x,z),w,q);
    };
    if (j) {
      rotation(j.Spine,0,lean);
      rotation(j.Head,track.yawHead,track.pitch-lean,.4*nod);
      if (j.Visor) j.Visor.scaling.y *= 1-.36*nod-.8*Math.abs(lean);
      if (gesture) {
        rotation(j.LeftUpperArm,-.32,-.46,-.2,gesture);
        rotation(j.LeftForearm,0,-1.38,0,gesture);
      }
    } else {
      a.head.rotation.set(track.pitch,track.yawHead,0);
      a.armL.rotation.x -= gesture*.55;
    }
    if (!goal || !weight) return palm(a);
    const torso = j?.Spine || a.torso;
    const shoulder = j?.RightUpperArm || a.shoulderR;
    const handProfile=a.operator?.expression;
    const up=Q.RotationYawPitchRoll(a.root.rotation.y,-Math.PI/2,0);
    let pivot=goal;
    if(handProfile?.socket) {
      up.multiplyInPlace(handProfile.twist);
      pivot=goal.subtract(handProfile.socket.rotateByQuaternionToRef(up,new V()));
    }
    const local = V.TransformCoordinates(pivot,torso.computeWorldMatrix(true).clone().invert())
      .subtractInPlace(shoulder.position);
    const p = solve(local.x,local.y,local.z,-a.forearmR.position.y,-a.hand.position.y);
    if (j) {
      rotation(shoulder,p.yaw,p.pitch,0,weight);
      rotation(j.RightForearm,0,p.bend,0,weight);
      j.RightForearm.computeWorldMatrix(true);
      // The measured socket still follows the actual world rotation after blending.
      const wrist = Q.Inverse(j.RightForearm.absoluteRotationQuaternion).multiply(up);
      Q.SlerpToRef(Q.Identity(),wrist,weight,j.RightHand.rotationQuaternion ||= Q.Identity());
    } else {
      a.shoulderR.rotation.y = p.yaw*weight;
      a.upperArmR.rotation.x = p.pitch*weight;
      a.forearmR.rotation.x = p.bend*weight;
    }
    return palm(a);
  }

  // A short look-ahead detour keeps two agents from braking nose-to-nose.
  // Final projection also protects stationary operators and terminal pedestals.
  function avoid(a,others,dir,sep) {
    for (const b of others) {
      if (a===b) continue;
      const dx=b.root.position.x-a.root.position.x, dz=b.root.position.z-a.root.position.z;
      const ahead=dx*dir.x+dz*dir.z, side=dx*dir.z-dz*dir.x;
      if (ahead>0 && ahead<1.22 && Math.abs(side)<.62) {
        const push=(side>.07 ? -1 : 1)*(.62-Math.abs(side))*(1.45-ahead);
        sep.x+=dir.z*push*2;
        sep.z-=dir.x*push*2;
      }
    }
  }
  function constrain(a,others,stations) {
    const p = a.root.position;
    function keepOut(q,r) {
      const x=p.x-q.x,z=p.z-q.z,d=Math.hypot(x,z);
      if (d<r && d>1e-6) { p.x=q.x+r*x/d; p.z=q.z+r*z/d; }
    }
    for (const b of others) if (b!==a) keepOut(b.root.position,.69);
    for (const st of stations) keepOut(st.root.position,.78);
  }
  root.DeskPose = {bearing,nearby,palm,perform,avoid,constrain};
})(globalThis);
