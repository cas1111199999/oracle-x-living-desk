// Private offline conversion. The output contains motion data and must stay
// with its authorized source. No character assets or clip samples ship in Git.
const fs=require("node:fs");
const {sequence,sampleSkeleton}=require("./prepare-idle.cjs");

function resample(rows){
  // The last sample repeats the first. Find leading ankle extrema so both
  // clips use the desk planner's contact phase, independently of clip start.
  const n=rows.length-1;
  if(n<8||n>240||!rows.every(r=>r.length===15&&r.every(Number.isFinite)))throw Error("Invalid cycle");
  const lead=rows.slice(0,n).map(r=>r[14]);
  const a=lead.indexOf(Math.max(...lead)),b=lead.indexOf(Math.min(...lead));
  const half=(b-a+n)%n;
  if(half<.30*n||half>.70*n||lead[a]<.12||lead[b]>-.12||
      Math.abs(rows[0][14]-rows[n][14])>.10)throw Error("Expected one alternating forward cycle");
  const samples=Array.from({length:32},(_,i)=>{
    const u=i<16?a+i*half/16:a+half+(i-16)*(n-half)/16;
    const k=Math.floor(u),f=u-k;
    return rows[k%n].map((v,j)=>v+(rows[(k+1)%n][j]-v)*f);
  });
  // Remove travel offsets and character-specific static joint angles. Keep
  // the signs and the relative timing of both arms, elbows and wrists.
  const limits=[.075,.07,.44,.25,.46,.24,.85,.58,.85,.58,.36,.36,.25,.25];
  return limits.map((limit,j)=>{
    const mean=samples.reduce((sum,row)=>sum+row[j],0)/32;
    return samples.map((row,i)=>{
      const value=.5*row[j]+.25*(samples[(i+31)%32][j]+samples[(i+1)%32][j])-mean;
      return Math.round(1e4*Math.max(-limit,Math.min(limit,value)));
    });
  });
}
function compile(bytes,run=false){
  const clip=sequence(bytes,run?/^Run_Fwd_C$/i:/^Walk_Fwd_C$/i,"forward cycle");
  if(clip.frames>241)throw Error("Cycle too long");
  const rows=[];
  for(let i=0;i<clip.frames;i++){
    const joint=sampleSkeleton(bytes,clip,i);
    const point=name=>{
      const p=joint(name).p;
      return p.clone().set(p.x,p.z,-p.y).multiplyScalar(.01);
    };
    const span=name=>{
      const d=point(name+"_l").sub(point(name+"_r"));
      if(d.x<.035)throw Error("Unexpected character basis");
      return [Math.atan2(-d.z,d.x),Math.atan2(d.y,Math.hypot(d.x,d.z))];
    };
    const arm=side=>{
      const u=point("upperarm_"+side),l=point("lowerarm_"+side),h=point("hand_"+side);
      const palm=point("middle_01_"+side).sub(h),fore=h.sub(l),upper=l.sub(u);
      const pitch=v=>Math.atan2(-v.z,-v.y);
      const angle=pitch(palm)-pitch(fore);
      return [pitch(upper),upper.angleTo(fore),Math.atan2(Math.sin(angle),Math.cos(angle)),
        Math.atan2(upper.x,Math.hypot(upper.y,upper.z))];
    };
    const hip=point("pelvis"),left=arm("r"),right=arm("l");
    rows.push([hip.x,hip.y,...span("thigh"),...span("upperarm"),left[0],left[1],right[0],right[1],
      left[2],right[2],left[3],right[3],point("foot_l").z-point("foot_r").z]);
  }
  return resample(rows);
}
module.exports={compile,resample};
if(require.main===module){
  const [walk,run,out]=process.argv.slice(2);
  const data={walk:compile(fs.readFileSync(walk)),run:compile(fs.readFileSync(run),true)};
  fs.writeFileSync(out,JSON.stringify(data),{flag:"wx"});
}
