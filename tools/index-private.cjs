"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {ENTRIES}=require("../living/variant-catalog.js");

async function verify(inventory){
  const rows=JSON.parse(fs.readFileSync(inventory,"utf8"));
  const dir=path.join(path.dirname(inventory),"downloads");
  const verified=new Set();
  for(const row of rows){
    if(row.valid!==true || !ENTRIES.some(e=>e.id===row.id) ||
       typeof row.file!=="string" || /[\\/:\0]/.test(row.file))continue;
    const file=path.join(dir,row.file);
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!stat?.isFile() || stat.size!==row.size)continue;
    const hash=createHash("sha256");
    for await(const chunk of fs.createReadStream(file))hash.update(chunk);
    if(hash.digest("hex")===row.sha256)verified.add(row.id);
  }
  return [...verified];
}
module.exports={verify};
if(require.main===module){
  if(!process.argv[2])throw Error("Usage: node tools/index-private.cjs path/to/inventory.json");
  verify(process.argv[2]).then(ids=>{
    const dir=path.resolve(__dirname,"../private-assets");
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,"collection-status.js"),
      "window.deskVerifiedArchives="+JSON.stringify(ids)+";\n");
    console.log(ids.length,"verified archives of",ENTRIES.length);
  });
}
