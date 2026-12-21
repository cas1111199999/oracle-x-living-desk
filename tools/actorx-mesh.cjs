// Offline adapter for static ActorX exports. Feed the existing rig compiler,
// without loading an FBX scene, running a material script or publishing assets.
function decodeActorX(b){
  const fail=reason=>{throw Error("ActorX: "+reason)};
  const name=(i,n)=>b.toString("utf8",i,i+n).split("\0")[0].trim();
  const u=i=>b.readUInt32LE(i);
  const f=i=>{const x=b.readFloatLE(i);if(!Number.isFinite(x))fail("non-finite value");return x};
  if(b.length>128*1024*1024||name(0,20)!=="ACTRHEAD")fail("invalid file");
  const chunks=new Map();
  for(let i=0;i<b.length;){
    if(i+32>b.length)fail("short header");
    const tag=name(i,20),size=u(i+24),count=u(i+28);
    i+=32;
    if(size*count>b.length-i)fail("chunk overrun");
    if(tag!=="ACTRHEAD"){
      if(chunks.has(tag))fail("duplicate chunk");
      chunks.set(tag,{i,size,count});
    }
    i+=size*count;
  }
  function chunk(tag,size,max){
    const c=chunks.get(tag);
    if(!c||c.size!==size||!c.count||c.count>max)fail("unsupported "+tag);
    return c;
  }
  const sk=chunk("REFSKELT",120,600),nodes=[],seen=new Set();
  // ActorX uses cm, Z up and conjugated non-root local orientations.
  // A proper -90 degree rotation around X preserves handedness.
  const xyz=i=>[f(i),f(i+8),-f(i+4)];
  for(let j=0;j<sk.count;j++){
    const i=sk.i+120*j,parent=u(i+72),key=name(i,64);
    if(!key||seen.has(key)||(j?parent>=j:parent!==0&&parent!==0xffffffff))fail("invalid hierarchy");
    seen.add(key);
    const q=[...xyz(i+76),f(i+88)],norm=Math.hypot(...q);
    if(Math.abs(norm*norm-1)>.01)fail("invalid orientation");
    if(j){(nodes[parent].children||=[]).push(j)}
    nodes.push({name:key,translation:xyz(i+92).map(v=>v*.01),rotation:q.map((v,k)=>(j&&k<3?-v:v)/norm)});
  }
  const pts=chunk("PNTS0000",12,500000),wedges=chunk("VTXW0000",16,500000);
  const normals=chunk("VTXNORMS",12,500000),weights=chunk("RAWWEIGHTS",12,4000000);
  if(normals.count!==pts.count)fail("expected per-point normals");
  const js=new Uint16Array(4*pts.count),ws=new Float32Array(js.length);
  for(let n=0;n<weights.count;n++){
    const i=weights.i+12*n,p=u(i+4),joint=u(i+8),w=f(i);
    if(p>=pts.count||joint>=nodes.length||w<0||w>1.001)fail("invalid influence");
    // Keep the strongest four, even when the input weights are unsorted.
    let k=4*p+3;
    if(w<=ws[k])continue;
    while(k>4*p&&ws[k-1]<w){ws[k]=ws[k-1];js[k]=js[k-1];k--}
    ws[k]=w;js[k]=joint;
  }
  const count=wedges.count;
  const attr={POSITION:new Float32Array(count*3),NORMAL:new Float32Array(count*3),
    TEXCOORD_0:new Float32Array(count*2),JOINTS_0:new Uint16Array(count*4),WEIGHTS_0:new Float32Array(count*4)};
  for(let n=0;n<count;n++){
    const i=wedges.i+16*n,p=u(i);
    if(p>=pts.count||!ws[4*p])fail("invalid or unweighted wedge");
    attr.POSITION.set(xyz(pts.i+p*12).map(x=>x*.01),n*3);
    attr.NORMAL.set(xyz(normals.i+p*12),n*3);
    attr.TEXCOORD_0.set([f(i+4),f(i+8)],n*2);
    const sum=ws[4*p]+ws[4*p+1]+ws[4*p+2]+ws[4*p+3];
    for(let k=0;k<4;k++){
      attr.JOINTS_0[4*n+k]=js[4*p+k];
      attr.WEIGHTS_0[4*n+k]=ws[4*p+k]/sum;
    }
  }
  const mat=chunk("MATT0000",88,128),wide=chunks.has("FACE3200");
  const faces=wide?chunk("FACE3200",18,1000000):chunk("FACE0000",12,1000000);
  const materials=Array.from({length:mat.count},(_,j)=>({name:name(mat.i+88*j,64)}));
  const groups=materials.map(()=>[]),w=wide?4:2;
  for(let n=0;n<faces.count;n++){
    const i=faces.i+n*faces.size,m=b[i+3*w];
    if(m>=groups.length)fail("invalid material");
    for(let k=0;k<3;k++){
      const idx=b.readUIntLE(i+w*k,w);
      if(idx>=count)fail("invalid face");
      groups[m].push(idx);
    }
  }
  // ActorX stores deltas per point. Expand through the wedge map, including
  // seam duplicates, before simplification remaps the retained vertices.
  const targets=[],targetNames=[];
  if(chunks.has("MRPHINFO")||chunks.has("MRPHDATA")){
    const info=chunk("MRPHINFO",68,256),data=chunk("MRPHDATA",28,3000000);
    if(info.count*count>12000000)fail("morph memory budget");
    const first=new Int32Array(pts.count).fill(-1),next=new Int32Array(count);
    for(let i=0;i<count;i++){
      const point=u(wedges.i+16*i);next[i]=first[point];first[point]=i;
    }
    let k=0;
    for(let i=0;i<info.count;i++){
      const at=info.i+i*68,label=name(at,64),end=k+u(at+64);
      if(!label||targetNames.includes(label)||end>data.count)fail("invalid morph header");
      const POSITION=new Float32Array(count*3),NORMAL=new Float32Array(count*3);
      for(;k<end;k++){
        const base=data.i+k*28,point=u(base+24);
        if(point>=pts.count)fail("invalid morph point");
        const dp=xyz(base).map(x=>x*.01),dn=xyz(base+12);
        for(let v=first[point];v!==-1;v=next[v]){
          POSITION.set(dp,v*3);NORMAL.set(dn,v*3);
        }
      }
      targets.push({POSITION,NORMAL});targetNames.push(label);
    }
    if(k!==data.count)fail("extra morph data");
  }
  const primitives=[];
  for(const [material,group] of groups.entries()){
    if(!group.length)continue;
    // Match winding to the supplied normals, including reversed exports.
    const p=attr.POSITION,n=attr.NORMAL;
    let dot=0;
    for(let k=0;k<group.length;k+=3){
      const a=3*group[k],b=3*group[k+1],c=3*group[k+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      dot+=(y*w-z*v)*n[a]+(z*u-x*w)*n[a+1]+(x*v-y*u)*n[a+2];
    }
    if(dot<0)for(let k=0;k<group.length;k+=3)[group[k],group[k+1]]=[group[k+1],group[k]];
    primitives.push({material,...(targets.length?{targets}:{}),attributes:attr,indices:Uint32Array.from(group)});
  }
  return {g:{nodes,skins:[{joints:nodes.map((_,i)=>i)}],materials,meshes:[{primitives,extras:{targetNames}}]},
    read:array=>array.slice()};
}
module.exports={decodeActorX};
