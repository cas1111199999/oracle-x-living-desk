// Private build tool for uncompressed, single-sequence ActorX bone animation.
// Only orientation deltas leave the compiler. Movement and support stay under IK.
const fs=require("node:fs");
function sequence(bytes,expected,label) {
  const parts=new Map(), name=i=>bytes.toString("ascii",i,i+20).split("\0")[0];
  if(bytes.length>128*1024*1024||name(0)!=="ANIMHEAD")throw Error("Invalid PSA");
  for(let start=0;start<bytes.length;){
    if(start+32>bytes.length)throw Error("Short header");
    const tag=name(start),size=bytes.readUInt32LE(start+24),count=bytes.readUInt32LE(start+28);
    const offset=start+32,end=offset+size*count;
    if(parts.has(tag)||end>bytes.length||!Number.isSafeInteger(end))throw Error("Invalid chunk");
    parts.set(tag,{offset,count,size});start=end;
  }
  const b=parts.get("BONENAMES"),info=parts.get("ANIMINFO"),keys=parts.get("ANIMKEYS");
  if(b?.size!==120||b.count<1||b.count>4096||info?.count!==1||info.size!==168||keys?.size!==32)
    throw Error("Unsupported PSA layout");
  const frames=bytes.readInt32LE(info.offset+164),rate=bytes.readFloatLE(info.offset+152);
  if(!expected.test(bytes.toString("ascii",info.offset,info.offset+64).split("\0")[0])||frames<2||frames>2400||!(rate>=1&&rate<=120)||
    bytes.readInt32LE(info.offset+128)!==b.count||keys.count!==frames*b.count)throw Error("Expected a single "+label);
  const bones=new Map(),parents=[];
  for(let i=0;i<b.count;i++){
    const at=b.offset+120*i,p=bytes.readInt32LE(at+72);
    if(i&&(p<0||p>=i))throw Error("Invalid parent");
    bones.set(bytes.toString("utf8",at,at+64).split("\0")[0],i);
    parents.push(p);
  }
  return {bones,parents,frames,rate,offset:keys.offset};
}
function sampleSkeleton(bytes,{bones,parents,offset},frame,math){
    const {Vector3:V,Quaternion:Q}=math||require("three");
    const memo=[];
    function joint(i){
      if(i===undefined)throw Error("Missing joint");
      if(memo[i])return memo[i];
      const read=k=>bytes.readFloatLE(offset+32*(frame*parents.length+i)+4*k);
      const p=new V(read(0),read(1),read(2)),q=new Q(read(3),read(4),read(5),read(6));
      if(!(q.lengthSq()>.5&&q.lengthSq()<1.5&&Number.isFinite(p.lengthSq())))throw Error("Invalid transform");
      q.normalize();
      if(i){
        const a=joint(parents[i]);
        p.applyQuaternion(a.q).add(a.p);q.conjugate().premultiply(a.q);
      }
      return memo[i]={p,q};
    }
    return n=>joint(bones.get(n));
}
function parse(bytes){return sequence(bytes,/idle|ldle/i,"idle");}
function compile(bytes) {
  const {bones,parents,frames,rate,offset}=parse(bytes);
  const {Vector3:V,Quaternion:Q,Matrix4:M}=require("three");
  const tracks={Spine:["spine_05","pelvis",.10],Head:["head","spine_05",.26],
    LeftUpperArm:["upperarm_r","spine_05",.21],RightUpperArm:["upperarm_l","spine_05",.21],
    LeftForearm:["lowerarm_r","upperarm_r",.18],RightForearm:["lowerarm_l","upperarm_l",.18]};
  const rest={},out={rate:+rate.toFixed(4),frames,tracks:{}},identity=new Q();
  let basis;
  for(let frame=0;frame<frames;frame++){
    const source=sampleSkeleton(bytes,{bones,parents,offset},frame);
    if(!basis){
      const x=source("upperarm_l").p.clone().sub(source("upperarm_r").p);
      x.z=0;if(x.length()<1)throw Error("No shoulder span");
      x.normalize();
      const y=new V(0,0,1),z=x.clone().cross(y);
      basis=new Q().setFromRotationMatrix(new M().makeBasis(x,y,z)).invert();
    }
    const world=n=>basis.clone().multiply(source(n).q);
    for(const [driver,[name,parent,limit]] of Object.entries(tracks)){
      const a=world(parent),local=a.clone().invert().multiply(world(name));
      if(!frame){rest[driver]={a,local:local.clone().invert()};out.tracks[driver]=[];}
      const base=rest[driver];
      const delta=base.a.clone().multiply(local).multiply(base.local).multiply(base.a.clone().invert()).normalize();
      const angle=delta.angleTo(identity);
      if(angle>limit)delta.slerp(identity,1-limit/angle);
      if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
      out.tracks[driver].push(...delta.toArray().map(x=>Math.round(x*32767)));
    }
  }
  return out;
}
module.exports={parse,compile,sequence,sampleSkeleton};
if(require.main===module){
  const clip=compile(fs.readFileSync(process.argv[2]));
  fs.writeFileSync(process.argv[3],JSON.stringify(clip),{flag:"wx"});
  console.log(clip.frames,clip.rate,Object.keys(clip.tracks).length);
}
