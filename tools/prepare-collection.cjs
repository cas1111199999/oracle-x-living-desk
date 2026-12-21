// Convert sequentially. Never invoke a shell or execute files in the drop folder.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {scanDirectory}=require("./ingest-collection.cjs");
const core=require("../rig-lab/rig-lab-core.js");
const write=(file,data)=>{
  const temp=file+"."+crypto.randomUUID();
  fs.writeFileSync(temp,data,{flag:"wx",mode:0o600});
  fs.renameSync(temp,file);
};
// A single, unambiguous directory can supply the desk-wide motion pack.
// Never combine a walk from one character with turns from a different rig.
function findClips(files){
  const names=["Walk_Fwd_C.psa","Run_Fwd_C.psa","Stop_Fwd_C.psa","Turn_L90_C.psa","Turn_R90_C.psa"];
  const paths=new Set(files);
  const groups=files.filter(f=>path.posix.basename(f)===names[0])
    .map(f=>names.map(n=>path.posix.join(path.posix.dirname(f),n)))
    .filter(group=>paths.has(group[1]));
  if(groups.length>1)throw Error("Multiple motion folders. Choose one manually in Wardrobe.");
  if(!groups.length)return [];
  return groups[0].every(f=>paths.has(f))?groups[0]:groups[0].slice(0,2);
}
async function prepare(input,output=path.resolve(__dirname,"../private-assets")){
  const src=fs.realpathSync(input);
  fs.mkdirSync(output,{recursive:true,mode:0o700});
  const dir=fs.realpathSync(output);
  if(dir===src||dir.startsWith(src+path.sep))throw Error("Use a separate source directory");
  const report=scanDirectory(src);
  const assets=[],skipped=[];
  let motion,used=[];
  try{
    const clips=findClips([...report.unmatched,...report.matched.map(m=>m.file)]);
    if(clips.length){
      motion=require("./prepare-locomotion.cjs").pack(...clips.map(f=>path.join(src,f)));
      used=clips;
    }
  }catch(error){skipped.push({file:"motion pack",reason:error.message});}
  const unmatched=report.unmatched.filter(file=>!used.includes(file));
  for(const row of report.matched){
    if(used.includes(row.file)||path.basename(row.file)==="maps.json")continue;
    const {file,ext,id,hero,stage,title}=row;
    const source=path.join(src,file);
    const key="mod-"+id+"-"+crypto.createHash("sha256").update(file).digest("hex").slice(0,12);
    const voice=[".wav",".ogg",".mp3"].includes(ext);
    const name=key+(voice?ext:".glb"),dest=path.join(dir,name);
    const tmp=dest+"."+crypto.randomUUID();
    try{
      if(fs.statSync(source).size>128*1024**2)throw Error("Source size limit");
      if(voice){
        if(fs.statSync(source).size>32*1024**2)throw Error("Voice size limit");
        fs.copyFileSync(source,tmp,fs.constants.COPYFILE_EXCL);
      }else{
        if(![".glb",".pskx",".psk"].includes(ext))throw Error("Extract or convert offline first");
        const model=ext===".glb"?core.validateGlbBuffer(fs.readFileSync(source)):null;
        if(model&&!model.ok)throw Error(model.error);
        if(model&&/^LivingDesk\.(extended\.1|private\.2|v1)$/.test(model.json.skins?.[0]?.name))
          fs.copyFileSync(source,tmp,fs.constants.COPYFILE_EXCL);
        else{
          const folder=path.dirname(source),tex=path.join(path.dirname(folder),"Textures");
          const textures=fs.existsSync(path.join(folder,"maps.json"))||!fs.existsSync(tex)?folder:tex;
          await require("./prepare-rig.cjs").convert(source,textures,tmp);
        }
        if(fs.statSync(tmp).size>64*1024**2)throw Error("Prepared model exceeds dashboard limit");
        const checked=core.validateGlbBuffer(fs.readFileSync(tmp));
        if(!checked.ok)throw Error(checked.error);
      }
      fs.renameSync(tmp,dest);
      assets.push({id,key,hero,stage,title,type:voice?"voice":"model",url:name});
    }catch(error){skipped.push({file,reason:error.message});}
    finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  }
  const json=JSON.stringify({version:1,assets,motion});
  write(path.join(dir,"private-catalog.json"),json);
  write(path.join(dir,"desk-private.js"),"window.deskPrivate="+json.replaceAll("<","\\u003c")+";\n");
  write(path.join(dir,"ingest-report.json"),JSON.stringify({...report,skipped,unmatched,unmatchedCount:unmatched.length,motionFiles:used},null,2));
  return {assets,skipped,unmatched,motionFiles:used,total:report.catalogCount};
}
module.exports={prepare,findClips};
if(require.main===module)prepare(process.argv[2]||path.resolve("private-assets/inbox"))
  .then(r=>console.log({catalog:r.total,ready:r.assets.length,clips:r.motionFiles.length,skipped:r.skipped.length,unknown:r.unmatched.length}))
  .catch(e=>{console.error(e.message);process.exitCode=1;});
