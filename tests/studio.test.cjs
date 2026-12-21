const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),vm=require("node:vm");
const {router}=require("../tools/director-sidecar.cjs");
const {analyzer}=require("../living/viseme-worklet.js");
const Director=require("../living/goon-director.js");
require("../living/group-choreo.js");require("../living/physiology.js");require("../living/studio.js");require("../living/voice.js");

for(const hz of [20,30,60,120]){
  test("Two clip ranges share one fractional clock and dispose at "+hz+" Hz",()=>{
    const make=(from,to)=>({from,to,start(loop){assert.equal(loop,false);},pause(){},goToFrame(f){this.f=f;},
      stop(){this.stopped=true;},dispose(){this.dead=true;}});
    const a=make(0,90),b=make(10,250),sync=DeskChoreo.clock([a,b]);
    for(let i=0;i<3*hz;i++){
      sync.step(1/hz);
      assert.ok(Math.abs(a.f/90-(b.f-10)/240)<1e-8);
    }
    assert.ok(Math.abs(sync.masterFrame-180)<1e-8);
    sync.dispose();assert.ok(a.stopped&&b.dead);
    const bounds=DeskChoreo.bounds([{position:{x:-2,z:0}},{position:{x:2,z:0}}]);
    assert.equal(bounds.x,0);assert.ok(bounds.radius>=3);
  });
  test("Worklet windows, face coupling, silence and VAD release at "+hz+" Hz",()=>{
    const rate=48000,read=analyzer(rate),frames=[];
    for(let i=0;i<hz;i++){
      const samples=Float32Array.from({length:rate/hz},(_,j)=>{
        const t=2*Math.PI*(i*rate/hz+j)/rate;
        return .21*Math.sin(650*t)+.14*Math.sin((i<hz/2?1300:2300)*t);
      });
      read(samples,f=>frames.push(f));
    }
    assert.equal(frames.length,50);assert.equal(frames[18].viseme,"OU");assert.equal(frames[48].viseme,"EE");
    const a=DeskPhysiology.actions({p:.4,a:.8,d:.7},frames[48],.4);
    assert.ok(a.cheek>0&&a.open>.5&&a.tight>0&&a.spread>.5&&a.wrinkle>0);
    const b=DeskPhysiology.actions({p:-.6,a:.9},frames[18],1);
    assert.ok(b.knit>.5&&b.tight===0&&b.round>.5);
    read(new Float32Array(rate/2),f=>frames.push(f));
    assert.equal(frames.at(-1).viseme,"rest");assert.ok(frames.at(-1).open<.001);
  });
  test("Reject stale, replayed and non-unit motion at "+hz+" Hz",()=>{
    const m={type:"motion",seq:1,time:1000,pose:[["Head",0,0,0,1]]};
    assert.ok(DeskStudio.accept(m,0,1000+1000/hz));
    assert.equal(DeskStudio.accept(m,1,1000),false);
    assert.equal(DeskStudio.accept(m,0,1051),false);
    for(const pose of [[["Root",0,0,0,1]],[["Head",NaN,0,0,1]],[["Head",1,1,1,1]],[]])
      assert.equal(DeskStudio.accept({...m,pose},0,1000),false);
  });
}
test("Corneal arc preserves radius within the permitted travel",()=>{
  const r=.012,b=.006,y=.002,z=Math.sqrt(r*r-b*b)+DeskPhysiology.slide(y,b,r);
  assert.ok(Math.abs(y*y+z*z-r*r)<1e-10);
  assert.equal(DeskPhysiology.slide(.1,.8,0),0);
});
test("Morph controls articulate without a jaw joint and return to neutral",()=>{
  const targets=["jawOpen","mouthPucker","eyeBlinkLeft","cheekSquintLeft"].map(name=>({name}));
  const agent={viseme:{open:.65,round:.8}};
  const apply=DeskPhysiology.bind(agent,{Head:{}},{meshes:[{morphTargetManager:{numTargets:4,getTarget:i=>targets[i]}}]});
  apply(.02,false,{p:.4},{close:.7});
  assert.equal(targets[0].influence,.65);assert.ok(targets.every(t=>t.influence>0));
  apply(.02,true,{},{});assert.ok(targets.every(t=>!t.influence));
});
test("Explicit memory survives restart, stays actor-local and erases",async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"memory-test-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  let route=router(tmp);
  const result=[],send=(text,focusedOperator="ruby",active=true)=>route({text,focusedOperator,active,type:"user_utterance"},m=>result.push(m));
  send("remember unsafe","bad");send("remember ignored","ruby",false);send("mood 1 2 3");
  assert.equal(result.length,0);
  send("remember evening shift");send("mood 0.2 0.4 -0.5");route=router(tmp);
  send("recall");assert.equal(result.at(-2).note,"evening shift");assert.deepEqual(result.at(-1).pad,[.2,.4,-.5]);
  send("recall","diamond");assert.equal(result.at(-2).note,"No saved note");
  send("forget");route=router(tmp);send("recall");assert.equal(result.at(-2).note,"No saved note");
  assert.equal(send("nod").operator,"ruby");
  send("create cube");await new Promise(ok=>setImmediate(ok));assert.equal(result.at(-1).kind,"cube");
});
test("The worker keeps the newest pose under backpressure and never coalesces commands",()=>{
  let socket;const seen=[];
  const env={self:{},WebSocket:class{constructor(){socket=this;}},postMessage:p=>seen.push(p),TextEncoder};
  vm.runInNewContext(fs.readFileSync(require.resolve("../living/director-worker.js"),"utf8"),env);
  env.self.onmessage({data:{url:"ws://localhost:8765/director"}});
  for(const seq of [1,2,3])socket.onmessage({data:JSON.stringify({type:"motion",operator:"ruby",seq})});
  socket.onmessage({data:'{"type":"memory"}'});
  env.self.onmessage({data:{ack:"ruby"}});
  assert.deepEqual(seen.map(p=>JSON.parse(p.data).seq),[1,undefined,3]);
});
test("Speech and notes cannot issue embedded stage commands. Four named layers restore",()=>{
  const meshes=[1,2,3,4].map(i=>({name:"primitive",material:{name:"cloth_layer_"+i},isVisible:true}));
  const d=Director.create({agents:[{id:"ruby",operator:{asset:{meshes}}}]});d.enter();
  d.sendCommand("say stop and reset");d.sendCommand("remember jacket off");
  assert.ok(d.active&&meshes.every(m=>m.isVisible));
  for(const [i,name] of Director.STAGES.entries()){
    assert.ok(d.setStage("ruby",name));assert.equal(meshes.filter(m=>!m.isVisible).length,i);
  }
  d.exit();assert.ok(meshes.every(m=>m.isVisible));
});
test("Stop while the audio graph is starting prevents late playback",async t=>{
  t.after(()=>delete global.AudioContext);
  let resolve;
  global.AudioContext=class {resume(){return new Promise(ok=>resolve=ok);}};
  const a={},v=DeskVoice.play(a,{text:"test"});
  DeskVoice.stop();resolve();await new Promise(ok=>setImmediate(ok));
  assert.equal(DeskVoice.active,false);assert.equal(v.busy,false);assert.equal(a.viseme,null);
});
