const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),vm=require("node:vm");
const {scanDirectory}=require("../tools/ingest-collection.cjs");
const {prepare}=require("../tools/prepare-collection.cjs");

test("compile matched models, cache, force and index audio without source paths",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,"private-assets");
  for(const ext of ["glb","pskx","pak"])
    fs.writeFileSync(path.join(root,"Nude_Emma_Frost_with_jiggle_physics."+ext),"model");
  fs.writeFileSync(path.join(root,"Nympho_Psylocke_VoiceLines.wav"),"audio");
  const manifest=scanDirectory(root);
  let calls=0;
  const convert=(input,dir,output)=>{
    assert.equal(dir,fs.realpathSync(root));
    fs.writeFileSync(output,String(++calls),{flag:"wx"});
  };
  const build=force=>prepare(manifest,root,{out,convert,force});
  assert.deepEqual((await build()).errors,[]);
  await build();
  assert.equal(calls,2);
  await build(true);
  assert.equal(calls,4);
  const window={};
  vm.runInNewContext(fs.readFileSync(path.join(out,"desk-private.js"),"utf8"),{window});
  assert.equal(window.deskCatalog.length,2);
  assert.equal(new Set(window.deskCatalog.map(row=>row[0])).size,2);
  const {psylocke,emma_frost}=window.deskCollectionManifest.byHero;
  assert.equal(fs.readFileSync(path.join(root,psylocke[0].url),"utf8"),"audio");
  assert.equal(emma_frost[0].key,window.deskCatalog[0][0]);
  assert.equal(fs.readFileSync(path.join(root,emma_frost[0].url),"utf8"),"3");
  const failed=await prepare(manifest,root,{out,force:true,convert(){throw Error("invalid");}});
  assert.equal(failed.errors.length,2);
  assert.equal(fs.readFileSync(path.join(root,emma_frost[0].url),"utf8"),"3");
});
