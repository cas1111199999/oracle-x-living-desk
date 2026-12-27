"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {createHash,randomUUID}=require("node:crypto");

async function prepare(manifest,source,{force=false,out=path.resolve(__dirname,"../private-assets"),convert}={}){
  const base=fs.realpathSync(source);
  const catalog=[],matched=[],byHero=Object.create(null),errors=[];
  for(const {id,hero,kind,stage,title,file} of manifest.matched){
    const ext=path.extname(file).toLowerCase();
    const model=kind==="character" && [".glb",".pskx"].includes(ext);
    if(!model && ![".wav",".ogg",".mp3",".wem",".bnk"].includes(ext))continue;
    const input=fs.realpathSync(path.resolve(base,file));
    const rel=path.relative(base,input);
    if(path.isAbsolute(rel)||rel.split(path.sep).includes(".."))throw Error("Outside collection");
    const key="private-"+createHash("sha256").update(id+"-"+file).digest("hex").slice(0,16);
    const folder=model?"models":"audio", name=key+(model?".glb":ext);
    const dir=path.join(out,folder), dest=path.join(dir,name);
    fs.mkdirSync(dir,{recursive:true});
    if(force||!fs.existsSync(dest)){
      // The rig compiler uses exclusive creation. Replace only after success.
      const tmp=path.join(dir,randomUUID()+".tmp");
      try{
        if(model)await (convert||require("./prepare-rig.cjs").convert)(input,path.dirname(input),tmp);
        else fs.copyFileSync(input,tmp,fs.constants.COPYFILE_EXCL);
        fs.renameSync(tmp,dest);
      }catch(error){
        errors.push({file,message:error.message});
        continue;
      }finally{fs.rmSync(tmp,{force:true});}
    }
    const url="./private-assets/"+folder+"/"+name;
    const row={id,hero,kind:model?"character":"audio",stage,title,key,url,file:url,ext:path.extname(name)};
    matched.push(row);
    (byHero[hero]||=[]).push(row);
    if(model)catalog.push([key,title,stage,url]);
  }
  fs.mkdirSync(out,{recursive:true});
  const report={collection:manifest.collection,matchedCount:matched.length,matched,byHero};
  fs.writeFileSync(path.join(out,"desk-private.js"),
    "window.deskCollectionManifest="+JSON.stringify(report)+";\nwindow.deskCatalog="+JSON.stringify(catalog)+";\n");
  return {report,errors};
}
module.exports={prepare};
if(require.main===module){
  const [manifest,source,...flags]=process.argv.slice(2);
  if(!source)throw Error("Usage: node tools/prepare-collection.cjs private-catalog.json <source-dir> [--force]");
  prepare(JSON.parse(fs.readFileSync(manifest,"utf8")),source,{force:flags.includes("--force")})
    .then(({report,errors})=>{
      console.log("Indexed",report.matchedCount,"local files");
      for(const e of errors)console.error(e.file,e.message);
      if(errors.length)process.exitCode=1;
    }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
