// CMU Graphics Lab, subject 91. Use the 2010 cgspeed BVH conversion at 120 Hz.
// node tools/prepare-stride.mjs <folder with 30.bvh, 23.bvh and 22.bvh> > living/strides.js
import fs from "node:fs";
import path from "node:path";
import {AnimationMixer,Vector3} from "three";
import {BVHLoader} from "three/examples/jsm/loaders/BVHLoader.js";

// Positive-Z passes only. Mark alternating leading ankle extrema, starting at +X.
const takes={strut:[30,2150,2240,2339,2448,2554],cool:[23,1441,1538,1620,1710,1786,1877,1962],
  brisk:[22,1316,1371,1430,1489,1544,1605,1671]};
function derive([take,...marks]){
  const file=path.join(process.argv[2],take+".bvh");
  const {skeleton,clip}=new BVHLoader().parse(fs.readFileSync(file,"utf8"));
  if(clip.duration*120<marks.at(-1))throw Error("Wrong take");
  const root=skeleton.bones[0],m=new AnimationMixer(root);
  m.clipAction(clip).play();
  const pos=name=>skeleton.getBoneByName(name).getWorldPosition(new Vector3());
  const angles=n=>{
    const d=pos("Left"+n).sub(pos("Right"+n));
    return [Math.atan2(-d.z,d.x),Math.asin(d.y/d.length())];
  };
  const arm=n=>{
    const v=pos(n+"ForeArm").sub(pos(n+"Arm"));
    const w=pos(n+"Hand").sub(pos(n+"ForeArm"));
    return [Math.atan2(-v.z,-v.y),v.angleTo(w)];
  };
  const cycles=(marks.length-1)/2,rows=[];
  for(let i=0;i<cycles*32;i++){
    const j=i>>4,t=i%16/16;
    m.setTime((1+marks[j]*(1-t)+marks[j+1]*t)/120);
    root.updateMatrixWorld(true);
    const h=pos("Hips");
    rows.push([h.x*.061,h.y*.061,...angles("UpLeg"),...angles("Arm"),...arm("Right"),...arm("Left")]);
  }
  // Remove global travel and standing offsets within each cycle. Average at common phase.
  const curves=[];
  for(let j=0;j<10;j++){
    const a=Array(32).fill(0);
    for(let c=0;c<cycles;c++){
      const v=rows.slice(c*32,c*32+32).map(r=>r[j]);
      const mean=v.reduce((s,x)=>s+x,0)/32;
      v.forEach((x,i)=>a[i]+=(x-mean)/cycles);
    }
    curves.push(a.map((x,i)=>Math.round(10000*(.5*x+.25*(a[(i+31)%32]+a[(i+1)%32])))));
  }
  return curves;
}
console.log("// Derived stride curves from mocap.cs.cmu.edu, NSF EIA-0196217. BVH by Bruce Hahne.");
console.log("globalThis.DeskStrides={");
for(const [name,marks] of Object.entries(takes))console.log("  "+name+":"+JSON.stringify(derive(marks))+",");
console.log("};");
