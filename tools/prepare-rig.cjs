// Offline build step. Requires Node 22+, three, sharp, meshoptimizer. No downloads.
// Usage: node prepare-rig.cjs model.glb|model.pskx diffuse-directory output.glb
const fs=require('node:fs'),path=require('node:path');
const {Vector3:V,Matrix4:M,Quaternion:Q}=require('./rig-math.cjs').load();
const sharp=require('sharp');
const MeshoptSimplifier=process.env.DESK_FULL_GEOMETRY==='1'?null:require('meshoptimizer').MeshoptSimplifier;
const core=require('../rig-lab/rig-lab-core.js');
function decode(file) {
  const b=fs.readFileSync(file);
  if(/\.pskx?$/i.test(file))return require('./actorx-mesh.cjs').decodeActorX(b);
  const r=core.validateGlbBuffer(b);
  if(!r.ok)throw Error(r.error);
  const g=r.json,bin=b.subarray(28+b.readUInt32LE(12));
  if(g.skins?.length!==1||g.meshes?.length!==1||g.animations?.length||g.cameras?.length)
    throw Error('Only static, single-skin exports supported. Keep animated inputs in Rig Lab.');
  function read(i,n) {
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],off=(v.byteOffset||0)+(a.byteOffset||0);
    const size={5126:4,5125:4,5123:2,5121:1}[a.componentType],step=v.byteStride||size*n;
    if(!size||a.sparse||a.count>3e6||off+step*(a.count-1)+size*n>bin.length)throw Error('Invalid accessor');
    const values=new Float32Array(a.count*n);
    for(let j=0;j<a.count;j++)for(let k=0;k<n;k++){
      const offset=off+step*j+size*k;
      values[j*n+k]=a.componentType===5126 ? bin.readFloatLE(offset) : bin.readUIntLE(offset,size)/(a.normalized?2**(8*size)-1:1);
    }
    return values;
  }
  return {g,read};
}
function normalize(g) {
  const src=g.skins[0].joints, inverse=new Map(src.map((k,i)=>[k,i]));
  if(src.length>600)throw Error('Joint budget exceeded');
  const names=src.map(k=>g.nodes[k].name),id=n=>names.indexOf(n);
  const parent=src.map(()=>-1);
  src.forEach((k,i)=>{for(const c of g.nodes[k].children||[])if(inverse.has(c))parent[inverse.get(c)]=i;});
  function bind(flip) {
    const result=[];
    for(const [i,k] of src.entries()) {
      const n=g.nodes[k],q=new Q(...n.rotation||[0,0,0,1]);
      if(n.matrix||n.scale?.some(v=>Math.abs(v-1)>.001)||parent[i]>=i)throw Error('Unsupported bind layout');
      const m=new M().compose(new V(...n.translation||[0,0,0]),flip?q.conjugate():q,new V(1,1,1));
      if(parent[i]>=0)m.premultiply(result[parent[i]]);
      result.push(m);
    }
    return result.map(m=>new V().setFromMatrixPosition(m));
  }
  const ok=p=>p[id('head')]?.y>1.25&&p[id('pelvis')]?.y>.7&&p[id('foot_l')]?.y<.25&&
    p[id('foot_r')]?.y<.25&&p[id('hand_l')]?.x>.2&&p[id('hand_r')]?.x<-.2;
  let p=bind(false);
  if(!ok(p))p=bind(true);
  if(!ok(p))throw Error('Incompatible bind space');
  const at=n=>p[id(n)],nodes=[],joints=[],world=[],index={},anchor=new Map();
  function add(name,par,pos) {
    const i=nodes.length;
    const t=pos.clone();if(par>=0){t.sub(world[par]);(nodes[par].children||=[]).push(i);}
    nodes.push({name,translation:t.toArray()});joints.push(i);world.push(pos);index[name]=i;return i;
  }
  const hip=add('Hips',-1,new V(0,1.019,0)),spine=add('Spine',hip,new V(0,1.339,0));
  add('Head',spine,new V(0,1.5552,-.0219));
  const tf=(a,b,rot=new Q(),scale=1)=>({point:v=>v.clone().sub(a).applyQuaternion(rot).multiplyScalar(scale).add(b),rot,scale});
  const body=tf(at('pelvis'),world[0],new Q(),.536/(at('head').y-at('pelvis').y));
  function driver(name,j,transform) {
    if(id(name)<0)throw Error('Missing '+name);
    anchor.set(id(name),{j,transform});
  }
  driver('root',hip,body);driver('pelvis',hip,body);driver('spine_01',spine,body);
  driver('head',2,tf(at('head'),world[2]));
  for(const sign of [-1,1]){
    // In a right-handed scene the +X arm is the desk's interaction arm.
    const s=sign>0?'Right':'Left',side=sign>0?'_l':'_r',a=n=>at(n+side);
    const arm=add(s+'UpperArm',spine,new V(.165*sign,1.402,-.046));
    const fore=add(s+'Forearm',arm,new V(.165*sign,1.159,-.046));
    const hand=add(s+'Hand',fore,new V(.165*sign,.831,-.046));
    const leg=add(s+'Thigh',hip,new V(.108*sign,1.019,0));
    const calf=add(s+'Shin',leg,new V(.108*sign,.585,0));
    const foot=add(s+'Foot',calf,new V(.108*sign,.151,0));
    const down=new V(0,-1,0);
    function link(name,next,j,len) {
      const delta=a(next).clone().sub(a(name));
      if(delta.length()<.07||delta.length()>.66)throw Error('Bad limb length');
      driver(name+side,j,tf(a(name),world[j],new Q().setFromUnitVectors(delta.clone().normalize(),down),len/delta.length()));
    }
    link('upperarm','lowerarm',arm,.243);link('lowerarm','hand',fore,.263);
    link('thigh','calf',leg,.434);link('calf','foot',calf,.434);
    driver('foot'+side,foot,tf(a('foot'),new V(.108*sign,a('foot').y,0)));
    const axis=a('middle_01').clone().sub(a('hand')).normalize();
    driver('hand'+side,hand,tf(a('hand'),world[hand].clone().add(new V(0,.065,0)),new Q().setFromUnitVectors(axis,down)));
  }
  const tr=[];
  for(let i=0;i<src.length;i++) {
    const d=anchor.get(i);
    tr[i]=d?.transform||tr[parent[i]];
    if(!tr[i])throw Error('Unknown joint root');
    add('src_'+names[i],d?.j??(15+parent[i]),tr[i].point(p[i]));
  }
  return {nodes,joints,world,tr,source:p};
}
async function convert(input,dir,output) {
  if(MeshoptSimplifier)await MeshoptSimplifier.ready;
  const {g,read}=decode(input),{nodes,joints,world,tr,source}=normalize(g);
  // DESK_PREVIEW_ONLY=1 is for a separate derivative, never the master.
  if(process.env.DESK_PREVIEW_ONLY==='1'){
    const omitted=require('./preview-profile.cjs').omitDormantBodyPoses(g);
    console.log('Preview body poses omitted:',omitted);
  }
  const pieces=[],views=[],acc=[],images=[],textures=[],materials=[],primitives=[];
  let length=0;
  function put(bytes){
    const view=views.length;views.push({buffer:0,byteOffset:length,byteLength:bytes.byteLength});
    const pad=(4-bytes.byteLength%4)%4;pieces.push(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength),Buffer.alloc(pad));length+=bytes.byteLength+pad;
    return view;
  }
  function accessor(arr,type,k){
    const a={bufferView:put(arr),componentType:arr instanceof Float32Array?5126:arr instanceof Uint32Array?5125:5123,count:arr.length/k,type};
    if(type==='VEC3'){
      a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(x=>-x);
      arr.forEach((x,i)=>{if(!Number.isFinite(x))throw Error('Invalid coordinate');a.min[i%3]=Math.min(x,a.min[i%3]);a.max[i%3]=Math.max(x,a.max[i%3]);});
    }
    return acc.push(a)-1;
  }
  const ib=accessor(new Float32Array(world.flatMap((p,i)=>{
    // Keep source vertices in the authored bind space. Each influenced bone
    // gets its own rest correction before blending, once, in the skin shader.
    if(i<15)return new M().makeTranslation(-p.x,-p.y,-p.z).toArray();
    const a=source[i-15],t=tr[i-15];
    return new M().makeRotationFromQuaternion(t.rot).scale(new V().setScalar(t.scale))
      .multiply(new M().makeTranslation(-a.x,-a.y,-a.z)).toArray();
  })),'MAT4',16);
  const byFile=new Map(),overrides=fs.existsSync(path.join(dir,'maps.json'))?JSON.parse(fs.readFileSync(path.join(dir,'maps.json'))):{};
  // Explicit maps only. ORM is linear RGB with occlusion in R, roughness
  // in G and metallic in B. Share it between the two glTF texture slots.
  async function detail(file,flip){
    if(typeof file!=="string"||!file||path.basename(file)!==file||!file.endsWith(".png"))
      throw Error("Expected a local PNG material map");
    const key=JSON.stringify(["detail",file,flip]);
    if(!byFile.has(key)){
      const src=sharp(path.join(dir,file)).resize({width:768,height:768,fit:"inside",
        withoutEnlargement:true}).toColourspace("srgb").removeAlpha();
      if(flip)src.linear([1,-1,1],[0,255,0]);
      const bytes=await src.png().toBuffer();
      byFile.set(key,textures.length);
      textures.push({source:images.push({mimeType:"image/png",bufferView:put(bytes)})-1});
    }
    return byFile.get(key);
  }
  let triangles=0;
  for(const pr of g.meshes[0].primitives) {
    const name=g.materials[pr.material].name, mat=Object.hasOwn(overrides,name)?overrides[name]:{};
    if(mat.skip)continue;
    const file=mat.file||name.replace(/^MI_/,'T_')+'_D.png';
    if(path.basename(file)!==file)throw Error('Unexpected texture path');
    const tex=path.join(dir,file);
    const pbr={metallicFactor:0,roughnessFactor:.76,baseColorFactor:[...(mat.tint||[1,1,1]),1]};
    const surface={name,doubleSided:true,pbrMetallicRoughness:pbr};
    if(fs.existsSync(tex)){
      const key=JSON.stringify([file,mat.mask,mat.channel,mat.irisRadius]);
      if(!byFile.has(key)){
        const rgb=sharp(tex).resize({width:768,height:768,fit:'inside',withoutEnlargement:true}).removeAlpha();
        let bytes,mimeType;
        if(mat.irisRadius!==undefined){
          if(mat.mask)throw Error('Use a separate material for the eyelid overlay');
          const size=512,raw={width:size,height:size,channels:3};
          const source=await sharp(tex).resize(size,size,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
          const pixels=require('./iris.cjs').irisAtlas(source,size,mat.irisRadius);
          bytes=await sharp(pixels,{raw}).png().toBuffer();
          mimeType='image/png';
        }else if(mat.mask){
          if(path.basename(mat.mask)!==mat.mask)throw Error('Unexpected mask path');
          const {data,info:{width,height}}=await rgb.png().toBuffer({resolveWithObject:true});
          const alpha=await sharp(path.join(dir,mat.mask)).resize(width,height,{fit:'fill'})
            .extractChannel(mat.channel??0).raw().toBuffer();
          bytes=await sharp(data).joinChannel(alpha,{raw:{width,height,channels:1}}).png().toBuffer();
          mimeType='image/png';
        }else{
          bytes=await rgb.jpeg({quality:87}).toBuffer();
          mimeType='image/jpeg';
        }
        byFile.set(key,textures.length);
        textures.push({source:images.push({mimeType,bufferView:put(bytes)})-1});
      }
      if(mat.mask){surface.alphaMode='MASK';surface.alphaCutoff=mat.cutoff??.3333;}
      pbr.baseColorTexture=surface.emissiveTexture={index:byFile.get(key)};
      surface.emissiveFactor=pbr.baseColorFactor.slice(0,3).map(x=>x*.4);
    }else if(!mat.tint)console.warn('No diffuse map for',name);
    if(mat.cornea){
      const opacity=mat.opacity??.12;
      if(!Number.isFinite(opacity)||opacity<0||opacity>.45)throw Error("Bad corneal opacity");
      surface.alphaMode="BLEND";
      pbr.baseColorFactor=[.82,.92,1,opacity];
      pbr.metallicFactor=0;pbr.roughnessFactor=.09;
      delete pbr.baseColorTexture;delete surface.emissiveTexture;
      surface.emissiveFactor=[0,0,0];
      surface.extras={deskCornea:true};
    }
    if(mat.wrinkle){
      // Babylon PBR detail uses alpha and green for tangent-space X and Y.
      // Store only a self-contained packed PNG, never the original path.
      if(typeof mat.wrinkle!=="string"||path.basename(mat.wrinkle)!==mat.wrinkle||!mat.wrinkle.endsWith(".png"))
        throw Error("Expected local wrinkle normal PNG");
      const {data,info}=await sharp(path.join(dir,mat.wrinkle))
        .resize({width:512,height:512,fit:"inside",withoutEnlargement:true})
        .toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
      for(let i=0;i<data.length;i+=4){
        data[i+3]=data[i];data[i]=data[i+2]=128;
        if(mat.flipGreen!==false)data[i+1]=255-data[i+1];
      }
      const bytes=await sharp(data,{raw:info}).png().toBuffer();
      surface.extras={...surface.extras,deskWrinkle:bytes.toString("base64")};
    }
    if(mat.normal){
      const scale=mat.normalScale??1;
      if(!Number.isFinite(scale)||scale<0||scale>2)throw Error("Bad normal strength");
      surface.normalTexture={index:await detail(mat.normal,mat.flipGreen!==false),scale};
    }
    if(mat.orm){
      const strength=mat.occlusionStrength??1;
      if(!Number.isFinite(strength)||strength<0||strength>1)throw Error("Bad occlusion strength");
      const index=await detail(mat.orm,false);
      surface.occlusionTexture={index,strength};
      pbr.metallicRoughnessTexture={index};
      pbr.metallicFactor=pbr.roughnessFactor=1;
    }
    const a=pr.attributes,ps=read(a.POSITION,3),ns=read(a.NORMAL,3),uv=read(a.TEXCOORD_0,2),js=read(a.JOINTS_0,4),ws=read(a.WEIGHTS_0,4);
    for(let i=0;i<ps.length/3;i++){
      let sum=0;
      for(let k=i*4;k<i*4+4;k++){
        if(!tr[js[k]]||!Number.isFinite(ws[k])||ws[k]<0)throw Error('Invalid influence');
        sum+=ws[k];
        js[k]+=15;
      }
      if(!sum)throw Error('Unweighted vertex');
      for(let k=4*i;k<4*i+4;k++)ws[k]/=sum;
    }
    let ix=Uint32Array.from(read(pr.indices,1));
    if(MeshoptSimplifier&&ix.length>1350){
      const ratio=mat.keepRatio??(/Head|Eyes/.test(name)?.39:.15);
      if(!Number.isFinite(ratio)||ratio<.05||ratio>1)throw Error('Invalid mesh ratio');
      [ix]=MeshoptSimplifier.simplifyWithAttributes(ix,ps,3,uv,2,[.2,.2],null,Math.floor(ix.length*ratio/3)*3,.018,['Permissive','Prune']);
    }
    const keep=[...new Set(ix)],remap=new Map(keep.map((v,i)=>[v,i]));
    const sub=(arr,k,Type=Float32Array)=>{const r=new Type(keep.length*k);keep.forEach((v,i)=>r.set(arr.subarray(v*k,v*k+k),i*k));return r;};
    const attributes={POSITION:accessor(sub(ps,3),'VEC3',3),NORMAL:accessor(sub(ns,3),'VEC3',3),TEXCOORD_0:accessor(sub(uv,2),'VEC2',2),JOINTS_0:accessor(sub(js,4,Uint16Array),'VEC4',4),WEIGHTS_0:accessor(sub(ws,4),'VEC4',4)};
    const indices=accessor(ix.map(x=>remap.get(x)),'SCALAR',1);
    const targets=(pr.targets||[]).map(t=>{
      const result={};
      for(const name of ["POSITION","NORMAL","TANGENT"])if(t[name]!=null){
        const values=read(t[name],3);
        if(values.length!==ps.length)throw Error("Mismatched corrective size");
        result[name]=accessor(sub(values,3),"VEC3",3);
      }
      if(!Object.keys(result).length)throw Error("Empty corrective");
      return result;
    });
    primitives.push({attributes,indices,...(targets.length?{targets}:{}),material:materials.push(surface)-1});triangles+=ix.length/3;
  }
  if(!primitives.length)throw Error('No visible primitives');
  nodes.push({mesh:0,skin:0,name:'Operator'});
  const data={asset:{version:'2.0',generator:'Living Desk rig adapter'},scene:0,scenes:[{nodes:[0,nodes.length-1]}],nodes,
   meshes:[{primitives,weights:g.meshes[0].weights,
     extras:{targetNames:g.meshes[0].extras?.targetNames}}],skins:[{name:'LivingDesk.extended.1',joints,skeleton:0,inverseBindMatrices:ib}],images,textures,materials,accessors:acc,bufferViews:views,buffers:[{byteLength:length}]};
  const outputBytes=core.packGlb(data,Buffer.concat(pieces));
  fs.writeFileSync(output,outputBytes,{flag:'wx'});
  console.log(output,triangles,'triangles',joints.length,'joints',images.length,'textures',length,'bytes');
}
if(require.main===module)convert(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
module.exports={decode,normalize,convert};

