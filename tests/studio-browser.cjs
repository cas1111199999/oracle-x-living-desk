// Optional real loopback integration. Requires Chromium, ws and FFmpeg with flite.
// No saved catalog, voice recording, sidecar memory or user profile is needed.
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {chromium}=require("playwright");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"desk-studio-"));
const server=require("../tools/serve-local.cjs").createServer();
const side=require("../tools/director-sidecar.cjs").create({dir});
const listen=(s,p)=>new Promise((ok,fail)=>s.once("error",fail).listen(p,"127.0.0.1",ok));
(async()=>{
  await Promise.all([listen(server,8080),listen(side,8765)]);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:["--enable-unsafe-swiftshader","--autoplay-policy=no-user-gesture-required"]});
  try{
    const page=await browser.newPage({viewport:{width:720,height:520}});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
    page.on("console",m=>{if(m.type()==="error"){errors.push(m.text());console.error(m.text());}});
    if(process.env.BABYLON_DIR)await page.route("https://cdn.babylonjs.com/**",r=>r.fulfill({
      path:path.join(process.env.BABYLON_DIR,path.basename(r.request().url())),contentType:"application/javascript"}));
    const wav=require("node:child_process").execFileSync("ffmpeg",["-v","error","-f","lavfi",
      "-i","sine=frequency=650:duration=5","-f","wav","pipe:1"]);
    await page.route("**/fixture.wav",r=>r.fulfill({body:wav,contentType:"audio/wav"}));
    if(process.env.RIG_FILE)await page.route("**/fixture.glb",r=>r.fulfill({path:process.env.RIG_FILE}));
    if(process.env.RIG_FILE)await page.route("**/replacement.glb",r=>r.fulfill({path:process.env.SWAP_FILE||process.env.RIG_FILE}));
    await page.addInitScript(({local,motion})=>{
      if(local){
        window.deskLooks=[["fixture","Local","Test","/fixture.glb"],
          ["replacement","Local","Replacement","/replacement.glb",null,{hero:"psylocke",stage:"skimpy"}]];
        window.deskDefaults={ruby:"fixture"};
      }
      window.deskPrivate={version:1,motion,assets:[{key:"mod-voice",hero:"psylocke",
        type:"voice",title:"Synthetic",url:"/fixture.wav"}]};
      // Synthetic Web Audio track. No permission request or physical microphone.
      navigator.mediaDevices.getUserMedia=async()=>{
        const c=new AudioContext(),osc=c.createOscillator(),out=c.createMediaStreamDestination();
        osc.connect(out);osc.start();
        window.micTrack=out.stream.getAudioTracks()[0];
        return out.stream;
      };
      let api;
      Object.defineProperty(window,"DeskDirectorUI",{get(){return api;},set(v){
        const attach=v.attach;
        v.attach=ctx=>{window.probe=ctx;document.getElementById("auto").checked=false;
          for(const a of ctx.agents)a.decideNextTask=()=>{};
          return attach(ctx);};
        api=v;
      }});
      window.lags=[];window.visemes=new Set();window.minGap=Infinity;
      window.applied=0;
      let studio;
      Object.defineProperty(window,"DeskStudio",{get(){return studio;},set(v){
        const create=v.create;
        v.create=ctx=>{
          const a=create(ctx),apply=a.packet;
          a.packet=m=>{if(m.type==="motion")lags.push(Date.now()-m.time);apply(m);};
          return a;
        };
        studio=v;
      }});
    },{local:!!process.env.RIG_FILE,motion:process.env.MOTION_FILE?
      JSON.parse(fs.readFileSync(process.env.MOTION_FILE,"utf8")):null});
    await page.goto("http://127.0.0.1:8080/");
    await page.waitForFunction(()=>window.probe&&probe.agents.every(a=>a.operator&&!a.loading));
    const stats=()=>page.evaluate(()=>{
      const s=probe.scene;
      return [s.skeletons,s.meshes,s.materials,s.textures,s.transformNodes,s.animationGroups].map(v=>v.length);
    });
    const base=await stats();
    if(process.env.MOTION_FILE)assert.ok(await page.evaluate(()=>probe.agents.every(a=>a.walkStyle==="game")));
    const audit=await page.evaluate(()=>{
      const s=probe.scene,agent=probe.agents.find(a=>a.id==="ruby"),op=agent.operator;
      const mesh=op.asset.meshes.find(m=>m.skeleton),sk=mesh.skeleton;
      s.onAfterRenderObservable.add(()=>{
        if(probe.agents.some(a=>a.clipKey==="stream"))applied++;
        for(const a of probe.agents)if(a.viseme?.active)visemes.add(a.viseme.viseme);
        const [a,b]=probe.agents;
        if(a.stageContact&&b.stageContact)minGap=Math.min(minGap,BABYLON.Vector3.Distance(DeskPose.palm(a),DeskPose.palm(b)));
      });
      window.contacts={links:op.expression?.contact?.stats.links||0,frames:0,peak:0};
      s.onAfterRenderObservable.add(()=>{
        const stats=op.expression?.contact?.stats;
        if(stats?.corrected){
          contacts.frames++;
          contacts.peak=Math.max(contacts.peak,stats.peak);
        }
      });
      const m=sk.getTransformMatrices(mesh);
      return {version:BABYLON.Engine.Version,local:op.local,shapes:mesh.morphTargetManager?.numTargets||0,
        bones:sk.bones.length,bytes:m.byteLength,storage:m.constructor.name,gpu:mesh.computeBonesUsingShaders,
        texture:sk.isUsingTextureForMatrices,type:sk.getTransformMatrixTexture(mesh)?.textureType,
        highp:s.getEngine().getCaps().highPrecisionShaderSupported};
    });
    console.log("Skinning",audit);
    if(process.env.CHECK_DETAIL)assert.ok(await page.evaluate(()=>probe.scene.materials.some(m=>m.detailMap?.isEnabled)));
    assert.equal(audit.version,"9.40.0");assert.equal(audit.local,!!process.env.RIG_FILE);
    assert.equal(audit.bytes,64*(audit.bones+1));
    const send=async t=>{await page.fill("#intent",t);await page.press("#intent","Enter");};
    try{
      await page.click("#stageOpen");
      await page.selectOption("#performer","ruby");
      await send("say Hello there. This is a local voice and sound check. We are ready to go.");
      await page.waitForFunction(()=>visemes.size>=2,null,{timeout:12000});
      console.log("Speech",await page.evaluate(()=>[...visemes]));
      await page.evaluate(()=>visemes.clear());
      await page.click("#speak");
      await page.waitForFunction(()=>document.getElementById("feedback").textContent.includes("1 / 1")&&
        probe.agents.some(a=>a.viseme?.f1===650));
      await page.click("#barge");
      await page.waitForFunction(()=>window.micTrack&&!DeskVoice.active,null,{timeout:3000});
      await page.click("#barge");
      assert.equal(await page.evaluate(()=>micTrack.readyState),"ended");
      console.log("Voice bank and barge-in passed");
      await page.click("#connect");
      await page.waitForFunction(()=>document.getElementById("connect").textContent==="Disconnect",null,{timeout:6500});
      await send("mood 0.4 0.3 0.2");
      await page.waitForFunction(()=>probe.agents.some(a=>a.stagePAD?.[0]===.4));
      await send("nod");
      await page.waitForFunction(()=>lags.length>=2&&applied>0);
      await page.waitForTimeout(800);
      const latency=await page.evaluate(()=>lags.slice().sort((a,b)=>a-b));
      const p=q=>latency[Math.floor(q*(latency.length-1))];
      console.log("Packet age ms",latency.length,p(.5),p(.95),p(1));assert.ok(p(.5)<50);
      console.log("Applied frames, isolation",await page.evaluate(()=>[applied,crossOriginIsolated]));
      await send("create orb");
      await page.waitForFunction(()=>probe.scene.getMeshByName("Stage orb")?.metadata.affordances[0]==="grip");
      await page.click("#pair");
      await page.waitForFunction(()=>minGap<.035&&document.getElementById("feedback").textContent==="Palms aligned",null,{timeout:35000});
      console.log("Pair",await page.evaluate(()=>minGap));
      await page.click("#stageExit");
      await page.waitForFunction(()=>probe.agents.every(a=>!a.stageContact&&!a.stageCue&&!a.stagePAD)&&!DeskVoice.active);
      assert.deepEqual(await stats(),base);assert.deepEqual(errors,[]);
      console.log("Restored",base);
      const contacts=await page.evaluate(()=>window.contacts);
      console.log("Secondary contacts",contacts);
      assert.ok(contacts.peak<=.34);
      if(process.env.CHECK_CONTACT)assert.ok(contacts.links>0&&contacts.frames>0);
      if(process.env.RIG_FILE){
        await page.click("#stageOpen");
        await page.selectOption("#performer","ruby");
        await page.selectOption("#outfit","skimpy");
        await page.waitForFunction(()=>probe.agents.some(a=>a.id==="ruby"&&a.look==="replacement"&&!a.loading));
        assert.equal((await stats())[0],base[0]);
        await page.click("#stageExit");
        assert.ok(await page.evaluate(()=>probe.agents.some(a=>a.id==="ruby"&&a.look==="fixture"&&!a.savedLook)));
        assert.deepEqual(await stats(),base);assert.deepEqual(errors,[]);
        console.log("Private wardrobe restored",base);
        console.log("Private arrivals",await page.evaluate(require("./arrival-probe.cjs")));
        assert.deepEqual(errors,[]);
      }
    }catch(e){
      console.dir(await page.evaluate(()=>[document.getElementById("feedback").textContent,minGap,lags,
        probe.agents.map(a=>[a.id,a.state,a.stageCue,a.root.position.asArray(),a.root.rotation.y])]),{depth:5});
      throw e;
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
  server.close();side.close();fs.rmSync(dir,{recursive:true,force:true});
});
