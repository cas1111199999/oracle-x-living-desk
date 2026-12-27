const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createHash}=require("node:crypto");
const {verify}=require("../tools/index-private.cjs");
require("../living/variant-catalog.js");
const director=require("../living/goon-director.js");

test("archive index excludes missing, invalid, altered and outside files",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"desk-index-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,"downloads"));
  for(const name of ["downloads/a","outside"])fs.writeFileSync(path.join(dir,name),"test");
  const entry={valid:true,file:"a",size:4,sha256:createHash("sha256").update("test").digest("hex")};
  const inventory=path.join(dir,"inventory.json");
  fs.writeFileSync(inventory,JSON.stringify([{}, {valid:false},{file:"../outside"},
    {file:"missing"},{size:3},{sha256:"wrong"},{id:999}].map((o,i)=>({...entry,id:i+1,...o}))));
  assert.deepEqual(await verify(inventory),[1]);
  fs.writeFileSync(path.join(dir,"downloads/a"),"edit");
  assert.deepEqual(await verify(inventory),[]);
});

test("voice cycles prepared local clips only and stops on mute, exit and reduced motion",()=>{
  const events=[];
  const d=director.create({agents:[{id:"diamond"}],createAudio:url=>({
    play:async()=>events.push(path.basename(url)),pause:()=>events.push("pause")
  })});
  d.registerVoicePack("emma_frost",["https://example.com/a.wav","./private-assets/audio/a.bnk",
    "./private-assets/audio/../a.mp3","./private-assets/audio/a.wav","./private-assets/audio/b.ogg"].map(url=>({url})));
  d.sendCommand("voice");
  d.enter();
  assert.deepEqual(events,[]);
  d.sendCommand("voice");
  d.sendCommand("voice");
  d.sendCommand("stop voice");
  assert.equal(d.active,true);
  d.sendCommand("voice");
  d.exit();
  d.enter();
  d.sendCommand("voice");
  d.step(.01,true);
  assert.deepEqual(events,["a.wav","pause","b.ogg","pause","a.wav","pause","b.ogg","pause"]);
});
