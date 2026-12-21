// Private offline conversion. The output contains motion data and must stay
// with its authorized source. No character assets or clip samples ship in Git.
const fs=require("node:fs");
const {sequence,sampleSkeleton:sample}=require("./prepare-idle.cjs");
const sampleSkeleton=(bytes,clip,i)=>sample(bytes,clip,i,require("./rig-math.cjs").load());

const limits=[.075,.07,.44,.25,.46,.24,.85,.58,.85,.58,.36,.36,.25,.25];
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
  return limits.map((limit,j)=>{
    const mean=samples.reduce((sum,row)=>sum+row[j],0)/32;
    return samples.map((row,i)=>{
      const value=.5*row[j]+.25*(samples[(i+31)%32][j]+samples[(i+1)%32][j])-mean;
      return Math.round(1e4*Math.max(-limit,Math.min(limit,value)));
    });
  });
}
// One-shots are additive. Remove their endpoint poses and net yaw so
// the navigator remains the sole owner of distance and facing.
const transitions={stop:"Stop_Fwd_C",left:"Turn_L90_C",right:"Turn_R90_C"};
function residual(rows){
  if(rows.length<8 || rows.length>241 || !rows.every(row=>row.length===15&&row.every(Number.isFinite)))
    throw Error("Invalid transition");
  return limits.map((max,j)=>Array.from({length:32},(_,i)=>{
    const u=i/31,k=u*(rows.length-1),a=Math.floor(k),f=k-a;
    const raw=rows[a][j]*(1-f)+rows[Math.ceil(k)][j]*f;
    const rest=rows[0][j]*(1-u)+rows.at(-1)[j]*u;
    const delta=raw-rest;
    return Math.round(1e4*Math.max(-max,Math.min(max,delta)));
  }));
}
// Map each ankle's floor-to-floor excursion onto one planner step.
// Preserve lift timing but keep world contact under IK, including runs.
function envelope(heights){
  const a=heights.slice(0,-1),n=a.length;
  if(n<8||n>240||!heights.every(Number.isFinite))throw Error("Bad ankle samples");
  const low=Math.min(...a),peak=Math.max(...a),h=peak-low;
  if(h<.025||h>.85||Math.abs(heights.at(-1)-a[0])>.06)throw Error("Bad ankle cycle");
  const at=i=>a[(i+n)%n],top=a.indexOf(peak);
  let start=top,end=top;
  while(top-start<n*.65&&at(start)>low+.035*h)start--;
  while(end-top<n*.65&&at(end)>low+.035*h)end++;
  if(end-start>n||end-start<3)throw Error("Missing support interval");
  return Array.from({length:32},(_,i)=>{
    if(i===0||i===31)return 0;
    const u=i/31,k=start+u*(end-start),m=Math.floor(k),f=k-m;
    const v=at(m)*(1-f)+at(m+1)*f-((1-u)*at(start)+u*at(end));
    return Math.round(Math.max(0,v)*10000);
  });
}
function clearances(bytes,run=false){
  const clip=sequence(bytes,run?/^Run_Fwd_C$/i:/^Walk_Fwd_C$/i,"forward cycle");
  if(clip.frames>241)throw Error("Cycle too long");
  const feet=[[],[]];
  for(let i=0;i<clip.frames;i++){
    const j=sampleSkeleton(bytes,clip,i);
    feet[0].push(j("foot_r").p.z*.01);
    feet[1].push(j("foot_l").p.z*.01);
  }
  return feet.map(envelope);
}
function compile(bytes,run=false){
  const clip=sequence(bytes,run?/^Run_Fwd_C$/i:/^Walk_Fwd_C$/i,"forward cycle");
  return resample(landmarks(bytes,clip));
}
function transition(bytes,key){
  if(!Object.hasOwn(transitions,key))throw Error("Unknown transition");
  const clip=sequence(bytes,new RegExp("^"+transitions[key]+"$","i"),key);
  const rows=landmarks(bytes,clip,true);
  const turn=rows.at(-1)[2]-rows[0][2];
  // In this export +X is the source left side.
  if(key==="stop"?Math.abs(turn)>.85:Math.abs(turn-(key==="left"?1:-1)*Math.PI/2)>.35)
    throw Error("Unexpected turn direction");
  const seconds=(clip.frames-1)/clip.rate;
  if(seconds<.25||seconds>2)throw Error("Unexpected transition duration");
  return {seconds,tracks:residual(rows)};
}
function landmarks(bytes,clip,oneShot=false){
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
      if(oneShot ? Math.hypot(d.x,d.z)<.035 : d.x<.035)throw Error("Unexpected character basis");
      return [Math.atan2(-d.z,d.x),Math.atan2(d.y,Math.hypot(d.x,d.z))];
    };
    const pelvis=span("thigh"),chest=span("upperarm");
    if(oneShot&&i){
      for(const [angles,k] of [[pelvis,2],[chest,4]]){
        const prev=rows.at(-1)[k],d=angles[0]-prev;
        angles[0]=prev+Math.atan2(Math.sin(d),Math.cos(d));
      }
    }
    // Resolve arm swing in the turning chest's local frame.
    const yaw=oneShot?chest[0]:0,c=Math.cos(yaw),s=Math.sin(yaw);
    const arm=side=>{
      const u=point("upperarm_"+side),l=point("lowerarm_"+side),h=point("hand_"+side);
      const palm=point("middle_01_"+side).sub(h),fore=h.sub(l),upper=l.sub(u);
      const pitch=v=>Math.atan2(-s*v.x-c*v.z,-v.y);
      const angle=pitch(palm)-pitch(fore);
      return [pitch(upper),upper.angleTo(fore),Math.atan2(Math.sin(angle),Math.cos(angle)),
        Math.atan2(c*upper.x-s*upper.z,Math.hypot(upper.y,s*upper.x+c*upper.z))];
    };
    const hip=point("pelvis"),left=arm("r"),right=arm("l");
    rows.push([hip.x,hip.y,...pelvis,...chest,left[0],left[1],right[0],right[1],
      left[2],right[2],left[3],right[3],point("foot_l").z-point("foot_r").z]);
  }
  return rows;
}
function pack(walk,run,...clips){
  if(!walk||!run||(clips.length!==0&&clips.length!==3))
    throw Error("Expected walk run [stop left90 right90]");
  const read=file=>{
    if(fs.statSync(file).size>128*1024**2)throw Error("PSA exceeds size limit");
    return fs.readFileSync(file);
  };
  const w=read(walk),r=read(run),data={walk:compile(w),run:compile(r,true)};
  if(clips.length){
    data.clearance={walk:clearances(w),run:clearances(r,true)};
    data.transitions=Object.fromEntries(Object.keys(transitions).map((key,i)=>[key,transition(read(clips[i]),key)]));
  }
  return data;
}
module.exports={compile,resample,transition,residual,clearances,envelope,pack};
if(require.main===module){
  const [walk,run,out,...clips]=process.argv.slice(2);
  if(!out)throw Error("Expected walk run output [stop left90 right90]");
  fs.writeFileSync(out,JSON.stringify(pack(walk,run,...clips)),{flag:"wx"});
}
