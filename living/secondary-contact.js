// Local angular constraints for compiled, metre-scale hair and cloth links.
// The solver never translates a bone, writes a body control or edits skin data.
(function(root){
  "use strict";
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function closest(p,a,b,out){
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
    const u=clamp(((p.x-a.x)*x+(p.y-a.y)*y+(p.z-a.z)*z)/Math.max(1e-12,x*x+y*y+z*z),0,1);
    out.x=a.x+u*x;out.y=a.y+u*y;out.z=a.z+u*z;
    return out;
  }
  // On a sphere of fixed link radius, the forbidden cap has angular
  // boundary cos(theta)=(r²+d²-R²)/(2rd). Select the nearest free tangent.
  function project(dir,reach,center,radius){
    const d=Math.hypot(center.x,center.y,center.z);
    if(!(d>1e-7&&reach>0&&radius>0))return false;
    const x=center.x/d,y=center.y/d,z=center.z/d;
    const dot=dir.x*x+dir.y*y+dir.z*z;
    const limit=(reach*reach+d*d-radius*radius)/(2*reach*d);
    if(dot<=limit+1e-8)return false;
    let tx=dir.x-dot*x,ty=dir.y-dot*y,tz=dir.z-dot*z;
    let len=Math.hypot(tx,ty,tz);
    if(len<1e-6){
      if(Math.abs(y)<.9){tx=-z;ty=0;tz=x;}
      else{tx=y;ty=-x;tz=0;}
      len=Math.hypot(tx,ty,tz);
    }
    const c=clamp(limit,-1,1),s=Math.sqrt(1-c*c)/len;
    dir.x=x*c+tx*s;dir.y=y*c+ty*s;dir.z=z*c+tz*s;
    return true;
  }
  function bind(j,groups){
    const {Vector3:V,Matrix:M,Quaternion:Q}=BABYLON;
    const links=[],caps=[],id=Q.Identity(),near=V.Zero(),sample=V.Zero(),center=V.Zero();
    const axis=V.Zero(),world=V.Zero(),inv=M.Identity(),adjust=Q.Identity();
    const cap=(a,b,r)=>{if(a&&b)caps.push({a,b,r,start:V.Zero(),end:V.Zero()});};
    cap(j.Spine,j.Head,.094);
    cap(j.Hips,j.Spine,.123);
    cap(j.LeftUpperArm,j.RightUpperArm,.078);
    cap(j.LeftThigh,j.RightThigh,.105);
    for(const side of ["Left","Right"]){
      cap(j[side+"UpperArm"],j[side+"Forearm"],.054);
      cap(j[side+"Forearm"],j[side+"Hand"],.041);
      cap(j[side+"Thigh"],j[side+"Shin"],.081);
    }
    const available=new Set(groups.flatMap(group=>group.bones));
    for(const node of available){
      const children=node.getChildren().filter(n=>available.has(n));
      // Shared branch points are fixed. Each downstream strand is independent.
      if(children.length!==1||node.getChildren().length!==1)continue;
      const bone=children[0].position,r=bone.length();
      if(!(r>=.022&&r<=.30))continue;
      let depth=0;
      for(let p=node.parent;available.has(p);p=p.parent)depth++;
      links.push({node,r,depth,rest:bone.scale(1/r),offset:Q.Identity(),limits:[]});
    }
    links.sort((a,b)=>a.depth-b.depth);
    const anchors=[...new Set(caps.flatMap(c=>[c.a,c.b]))];
    function updateCaps(){
      for(const a of anchors)a.computeWorldMatrix(true);
      for(const c of caps){
        c.start.copyFrom(c.a.getAbsolutePosition());
        c.end.copyFrom(c.b.getAbsolutePosition());
      }
    }
    const stats={links:links.length,capsules:caps.length,corrected:0,peak:0};
    function solve(link,calibrate){
      const mat=link.node.computeWorldMatrix(true);
      mat.invertToRef(inv);
      if(calibrate)axis.copyFrom(link.rest);
      else link.rest.rotateByQuaternionToRef(link.offset,axis);
      let changed=false,k=0;
      for(const part of [.5,1]){
        const reach=link.r*part;
        for(const c of caps){
          axis.scaleToRef(reach,sample);
          V.TransformCoordinatesToRef(sample,mat,world);
          closest(world,c.start,c.end,near);
          if(calibrate){
            // Preserve the authored rest clearance, including inset roots.
            link.limits.push(Math.max(0,Math.min(c.r+.008,V.Distance(near,world)-.002)));
            continue;
          }
          const radius=link.limits[k++];
          if(V.DistanceSquared(near,world)>=radius*radius)continue;
          V.TransformCoordinatesToRef(near,inv,center);
          if(project(axis,reach,center,radius))changed=true;
        }
      }
      if(changed){
        Q.FromUnitVectorsToRef(link.rest,axis,adjust);
        link.offset.copyFrom(adjust);
        link.offset.normalize();
        const angle=2*Math.acos(clamp(Math.abs(link.offset.w),0,1));
        if(angle>.34)Q.SlerpToRef(id,link.offset,.34/angle,link.offset);
        stats.corrected++;
        stats.peak=Math.max(stats.peak,Math.min(angle,.34));
      }
    }
    if(links.length){
      updateCaps();
      for(const link of links)solve(link,true);
    }
    function step(dt,reduced){
      stats.corrected=stats.peak=0;
      if(!links.length)return;
      if(!reduced)updateCaps();
      const retain=Math.exp(-20*dt);
      for(const link of links){
        if(reduced){link.offset.copyFrom(id);continue;}
        // The spring pass has already written an absolute local pose.
        const q=link.node.rotationQuaternion;
        if(!q)continue;
        Q.SlerpToRef(id,link.offset,retain,link.offset);
        solve(link,false);
        q.multiplyInPlace(link.offset).normalize();
      }
    }
    return {step,stats};
  }
  const api={bind,closest,project};
  root.DeskSecondaryContact=api;
  if(typeof module!=="undefined")module.exports=api;
})(globalThis);
