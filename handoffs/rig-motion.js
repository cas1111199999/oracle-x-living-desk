// Meter-scale poses for the desk's original OperatorRig, in a right-handed scene.
(function (root) {
  "use strict";
  const { Vector3: V, Quaternion: Q } = BABYLON;
  const anchors = {
    release: [-1.08, 1.48, .38], catch: [1.08, 1.48, .38],
    inspect: [1.18, 1.54, .42], dock: [1.12, 1.24, .34]
  };
  const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
  const ease = v => {
    const t = Math.max(0, Math.min(1, v));
    return t*t*(3-2*t);
  };
  const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*ease(t));
  const rubyRest = [-1.13,1.35,.35], diamondRest = [1.56,1.01,.43];
  const rest = () => ({ ruby:rubyRest, diamond:diamondRest, gaze:rubyRest,
    wind:0, recoil:0, nod:0, open:0 });

  function pose(frame, miss) {
    const p = rest();
    if (!frame) return p;
    const {phase, progress:t, position} = frame;
    const receive = miss ? [1.23,1.12,.38] : anchors.catch;
    if (phase === "anticipate") {
      const low = [-1.41,1.17,.47];
      p.wind = Math.sin(Math.PI*t);
      p.ruby = t < .4 ? mix(rubyRest,low,t/.4) : mix(low,anchors.release,(t-.4)/.6);
      p.diamond = mix(diamondRest,receive,t*.65);
      p.gaze = p.ruby;
    } else {
      p.ruby = mix(anchors.release,[-1.55,1.04,.4],(frame.time-.45)/.76);
      p.gaze = position;
      if (phase === "flight") {
        p.ruby[1] += .1*Math.sin(Math.PI*Math.min(t*3,1));
        p.diamond = mix(diamondRest,receive,.65+t*.8);
        p.open = Math.sin(Math.PI*t);
      } else {
        p.diamond = position.slice();
        if (phase === "absorb") {
          p.recoil = Math.sin(Math.PI*t);
          p.diamond[0] += .085*p.recoil;
          p.diamond[1] -= .09*p.recoil;
          p.gaze = p.diamond;
        }
        if (phase === "inspect") p.nod = Math.sin(Math.PI*ease((t-.44)/.56));
      }
    }
    return p;
  }

  function settle(previous, docked, t) {
    const p = rest();
    if (docked) {
      p.ruby = [-1.55,1.04,.4];
      p.gaze = anchors.dock;
    }
    for (const k of ["ruby","diamond","gaze"]) p[k] = mix(previous[k],p[k],t);
    for (const k of ["wind","recoil","nod","open"]) p[k] = previous[k]*(1-ease(t));
    return p;
  }

  // The palm faces up. The center of the floating signal is 9 cm above
  // the wrist. Measure it through the loaded hand node, including ancestors.
  const grip = new V(0,0,.09);
  function readPalm(hand) {
    return V.TransformCoordinates(grip,hand.computeWorldMatrix(true)).asArray();
  }

  function operator(joints, sender) {
    const dir = sender ? 1 : -1;
    const arm = sender ? "Left" : "Right";
    const free = sender ? "Right" : "Left";
    const yaw = dir*1.15;
    const hand = joints[arm+"Hand"];
    const elbow = joints[arm+"Forearm"];
    const shoulder = joints[arm+"UpperArm"];
    const a = elbow.position.length(), b = hand.position.length();
    const rotate = (node,y,x,z=0) =>
      Q.RotationYawPitchRollToRef(y,x,z,node.rotationQuaternion ||= Q.Identity());
    const local = (node,point) =>
      V.TransformCoordinates(V.FromArray(point),node.computeWorldMatrix(true).clone().invert());
    joints.Hips.position.set(-1.45*dir,.95,0);
    rotate(joints.Hips,yaw,0);
    const palmOrientation = Q.RotationYawPitchRoll(yaw,-Math.PI/2,0);

    function reach(target) {
      const wrist = V.FromArray(target);
      wrist.y -= grip.z;
      const d = local(joints.Spine,wrist.asArray()).subtractInPlace(shoulder.position);
      const r = Math.min(a+b-1e-6,Math.max(Math.abs(a-b)+1e-6,d.length()));
      const angle = (u,v,w) => Math.acos(clamp((u*u+v*v-w*w)/(2*u*v),1));
      rotate(shoulder,Math.atan2(d.x,d.z),angle(a,r,b)-Math.atan2(Math.hypot(d.x,d.z),-d.y));
      rotate(elbow,0,angle(a,b,r)-Math.PI);
      elbow.computeWorldMatrix(true);
      hand.rotationQuaternion = Q.Inverse(elbow.absoluteRotationQuaternion).multiply(palmOrientation);
      return readPalm(hand);
    }

    function apply(p) {
      const lean = sender ? .18*p.wind : -.15*p.recoil + .07*p.nod;
      rotate(joints.Spine,sender ? -.21*p.wind : .1*p.recoil,lean);
      rotate(joints[free+"UpperArm"],0,-.14+lean,dir*.13);
      rotate(joints[free+"Forearm"],0,-.29-Math.abs(lean));
      const gaze = local(joints.Spine,p.gaze).subtractInPlace(joints.Head.position);
      const pitch = -Math.atan2(gaze.y,Math.hypot(gaze.x,gaze.z));
      rotate(joints.Head,clamp(Math.atan2(gaze.x,gaze.z),.95),
        clamp(pitch,.64)+(sender ? 0 : .14*p.nod),sender ? 0 : .09*p.nod);
      joints.Visor.scaling.y = 1+.28*p.open-(sender ? 0 : .46*p.recoil+.22*p.nod);
      return reach(sender ? p.ruby : p.diamond);
    }
    return {apply, palm:()=>readPalm(hand)};
  }
  root.HandoffMotion = {anchors,operator,pose,settle};
})(globalThis);
