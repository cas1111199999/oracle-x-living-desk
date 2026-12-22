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
const defaultDir=path.resolve(__dirname,"../private-assets");
function sourceFile(root,file){
  const abs=path.resolve(root,file),rel=path.relative(root,abs);
  if(!rel||path.isAbsolute(rel)||rel.split(path.sep).includes("..")||fs.realpathSync(abs)!==abs||
    !fs.statSync(abs).isFile())throw Error("Outside collection or unsafe source");
  return abs;
}
// Accept a folder directly or an explicitly reviewed ingest report plus source.
async function prepare(input,output,options={}){
  const reviewed=typeof input!=="string";
  const {force=false,convert}=options;
  const src=fs.realpathSync(reviewed?output:input);
  const report=reviewed?input:scanDirectory(src);
  if(!Array.isArray(report?.matched)||!Array.isArray(report.unmatched??[]))throw Error("Invalid ingest report");
  const target=options.out||(reviewed?defaultDir:output)||defaultDir;
  fs.mkdirSync(target,{recursive:true,mode:0o700});
  const dir=fs.realpathSync(target);
  if(dir===src||(!reviewed&&dir.startsWith(src+path.sep)))throw Error("Use a separate source directory");
  const assets=[],skipped=[],errors=[],unknown=report.unmatched||[],seen=new Set();
  let motion,used=[],cached=0;
  try{
    const clips=findClips([...unknown,...report.matched.map(m=>m.file)]);
    if(clips.length){
      motion=require("./prepare-locomotion.cjs").pack(...clips.map(f=>sourceFile(src,f)));
      used=clips;
    }
  }catch(error){errors.push({file:"motion pack",message:error.message});}
  const unmatched=unknown.filter(file=>!used.includes(file));
  for(const row of report.matched){
    const {file,id,hero,stage,title}=row;
    if(used.includes(file)||path.basename(file)==="maps.json")continue;
    if(!Number.isSafeInteger(id)||id<1||!/^[a-z][a-z0-9_]{0,60}$/.test(hero))throw Error("Invalid catalog identity");
    const ext=path.extname(file).toLowerCase(),voice=[".wav",".ogg",".mp3"].includes(ext);
    if(!voice&&![".glb",".pskx",".psk"].includes(ext)){
      skipped.push({file,reason:"Extract or convert offline first"});continue;
    }
    const key="mod-"+id+"-"+crypto.createHash("sha256").update(file).digest("hex").slice(0,12);
    if(seen.has(key))continue;
    seen.add(key);
    const name=key+(voice?ext:".glb"),dest=path.join(dir,name);
    const tmp=dest+"."+crypto.randomUUID();
    const entry={id,key,hero,stage,title,type:voice?"voice":"model",url:name};
    const reusable=fs.existsSync(dest)&&fs.realpathSync(dest)===dest&&fs.statSync(dest).isFile();
    try{
      const source=sourceFile(src,file);
      const stat=fs.statSync(source);
      if(stat.size>(voice?32:128)*1024**2)throw Error("Source size limit");
      if(!force&&reusable&&fs.statSync(dest).mtimeMs>=stat.mtimeMs){
        assets.push(entry);cached++;continue;
      }
      if(voice)fs.copyFileSync(source,tmp,fs.constants.COPYFILE_EXCL);
      else{
        const folder=path.dirname(source),tex=path.join(path.dirname(folder),"Textures");
        const textures=folder===src||fs.existsSync(path.join(folder,"maps.json"))||!fs.existsSync(tex)?folder:tex;
        if(fs.realpathSync(textures)!==textures)throw Error("Unexpected texture directory");
        if(convert)await convert(source,textures,tmp);
        else{
          const model=ext===".glb"?core.validateGlbBuffer(fs.readFileSync(source)):null;
          if(model&&!model.ok)throw Error(model.error);
          if(model&&/^LivingDesk\.(extended\.1|private\.2|v1)$/.test(model.json.skins?.[0]?.name))
            fs.copyFileSync(source,tmp,fs.constants.COPYFILE_EXCL);
          else await require("./prepare-rig.cjs").convert(source,textures,tmp);
          if(fs.statSync(tmp).size>64*1024**2)throw Error("Prepared model exceeds dashboard limit");
          const checked=core.validateGlbBuffer(fs.readFileSync(tmp));
          if(!checked.ok)throw Error(checked.error);
        }
      }
      fs.renameSync(tmp,dest);
      assets.push(entry);
    }catch(error){
      errors.push({file,message:error.message,retained:reusable});
      if(reusable)assets.push(entry);
      else skipped.push({file,reason:error.message});
    }finally{fs.rmSync(tmp,{force:true});}
  }
  const json=JSON.stringify({version:1,assets,motion});
  const matched=assets.map(a=>({...a,kind:a.type==="model"?"character":"audio",
    file:"./private-assets/"+a.url,url:"./private-assets/"+a.url,ext:path.extname(a.url)}));
  const byHero=Object.create(null);
  for(const a of matched)(byHero[a.hero]||=[]).push(a);
  const legacy={matched,matchedCount:matched.length,byHero};
  const catalog=matched.filter(a=>a.type==="model").map(a=>[a.key,a.title,a.stage,a.url]);
  const assign=(name,data)=>"window."+name+"="+JSON.stringify(data).replaceAll("<","\\u003c")+";\n";
  write(path.join(dir,"private-catalog.json"),json);
  write(path.join(dir,"desk-private.js"),assign("deskPrivate",{version:1,assets,motion})+
    assign("deskCollectionManifest",legacy)+assign("deskCatalog",catalog));
  write(path.join(dir,"ingest-report.json"),JSON.stringify({...report,skipped,errors,cached,unmatched,
    unmatchedCount:unmatched.length,motionFiles:used},null,2));
  return {assets,report:legacy,errors,skipped,cached,unmatched,motionFiles:used,total:report.catalogCount};
}
module.exports={prepare,findClips};
if(require.main===module)(async()=>{
  const args=process.argv.slice(2),force=args.includes("--force");
  const [input,source,...extra]=args.filter(f=>f!=="--force");
  if(extra.length)throw Error("Expected folder or manifest and source [--force]");
  const r=source?await prepare(JSON.parse(fs.readFileSync(input,"utf8")),source,{force}):
    await prepare(input||path.resolve("private-assets/inbox"),undefined,{force});
  console.log({catalog:r.total,ready:r.assets.length,cached:r.cached,clips:r.motionFiles.length,
    skipped:r.skipped.length,unknown:r.unmatched.length,errors:r.errors.length});
  if(r.errors.length)process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
