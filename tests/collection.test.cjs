const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {prepare}=require("../tools/prepare-collection.cjs");
const {createServer}=require("../tools/serve-local.cjs");
const {ENTRIES}=require("../living/variant-catalog.js");
const {scanDirectory}=require("../tools/ingest-collection.cjs");
require("../living/director-ui.js");
test("all 168 explicit paths index deterministically and blocked formats stay unserved",async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"catalog-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const src=path.join(tmp,"input"),out=path.join(tmp,"out");fs.mkdirSync(src);
  for(const e of ENTRIES)fs.writeFileSync(path.join(src,"mod-"+e.id+(e.kind==="audio"?".wav":".pak")),"fixture");
  fs.writeFileSync(path.join(src,"mod-17.glb"),"bad");
  const manifest=scanDirectory(src);
  assert.equal(new Set(manifest.matched.map(e=>e.id)).size,168);
  const result=await prepare(src,out);
  assert.equal(result.assets.length,ENTRIES.filter(e=>e.kind==="audio").length);
  assert.equal(result.assets.length+result.skipped.length,169);
  assert.ok(!fs.readFileSync(path.join(out,"desk-private.js"),"utf8").includes(tmp));
  assert.equal(JSON.parse(fs.readFileSync(path.join(out,"private-catalog.json"))).assets.length,result.assets.length);
});
test("loopback serves dashboard and rejects tooling, raw files and manifests with paths",async t=>{
  const server=createServer();
  await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
  t.after(()=>server.close());
  const base="http://127.0.0.1:"+server.address().port;
  for(const url of ["/","/living/natural-gait.js"])assert.equal((await fetch(base+url)).status,200);
  assert.equal((await fetch(base+"/tools/prepare-rig.cjs")).status,404);
  for(const url of ["/.git/config","/private-assets/inbox/bad.psk","/private-assets/ingest-report.json"])
    assert.equal((await fetch(base+url)).status,403);
  assert.equal((await fetch(base,{method:"POST"})).status,405);
});
test("phone manifest confines voice and rig URLs to its own origin",async t=>{
  global.location=new URL("https://example.org/");
  t.after(()=>delete global.location);
  const env={deskPrivate:{assets:["hero.glb","https://foreign.invalid/x.glb","clip.wav"].map((url,i)=>({
    hero:"test",key:"mod-"+i,url,type:i===2?"voice":"model"}))}};
  await DeskDirectorUI.catalog(env);
  assert.equal(env.deskLooks.length,1);
  assert.equal(env.deskVoices.test.length,1);
});
test("motion discovery never combines partial, duplicate or cross-character takes",()=>{
  const {findClips}=require("../tools/prepare-collection.cjs");
  const names=["Walk_Fwd_C","Run_Fwd_C","Stop_Fwd_C","Turn_L90_C","Turn_R90_C"].map(n=>n+".psa");
  assert.deepEqual(findClips(names),names);
  assert.deepEqual(findClips(names.slice(0,4)),names.slice(0,2));
  assert.deepEqual(findClips([names[0],"other/"+names[1]]),[]);
  assert.throws(()=>findClips([...names,...names.map(n=>"other/"+n)]),/Multiple/);
  assert.throws(()=>require("../tools/rig-math.cjs").babylonMath({Engine:{Version:"unknown"}}),/9.40/);
});
test("older bootstrap and catalog formats resolve page URLs without duplicating the roster",async t=>{
  global.location=new URL("http://127.0.0.1:8080/");
  t.after(()=>delete global.location);
  const key="private-abcdef0123456789",url="./private-assets/models/"+key+".glb";
  const env={deskCatalog:[[key,"Copy","skimpy",url]],deskCollectionManifest:{matched:[
    {key,hero:"test",url,kind:"character",stage:"skimpy"},
    {id:8,hero:"test",file:"voice.ogg",kind:"audio"},
    {id:9,hero:"test",file:"https://unexpected.invalid/test.glb",kind:"character"}
  ]}};
  await DeskDirectorUI.catalog(env);
  assert.equal(env.deskLooks.length,1);
  assert.equal(env.deskLooks[0][3],new URL(url,location).href);
  assert.equal(env.deskLooks[0][5].stage,"skimpy");
  assert.equal(env.deskVoices.test[0].url,new URL("voice.ogg",location).href);
});
test("reviewed manifests cannot read paths outside their source or overwrite unrelated files",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"private-review-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const src=path.join(root,"source"),out=path.join(root,"out");
  fs.mkdirSync(src);fs.writeFileSync(path.join(root,"outside.wav"),"external");
  const entry={id:4,hero:"test",title:"Sample",file:"../outside.wav"};
  const r=await prepare({matched:[entry]},src,{out});
  assert.equal(r.errors.length,1);assert.equal(r.assets.length,0);
  await assert.rejects(prepare({matched:[{...entry,id:"../../other"}]},src,{out}),/identity/);
});
