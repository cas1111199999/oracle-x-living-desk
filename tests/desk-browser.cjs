// Optional Playwright smoke and fault checks for the actual root dashboard.
// Wrap the scene factory in the test realm only. No global control API in production.
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
const {mkdirSync}=require("node:fs");
const evidence=process.env.DESK_EVIDENCE;
if(evidence) mkdirSync(evidence,{recursive:true});

async function open(browser,width,height,localURL) {
  const mobile=width<600;
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  page.errors=[];
  page.on("console",message=>{if(message.type()==="error")page.errors.push(message.text());});
  page.on("pageerror",e=>{page.errors.push(e.message);console.error(e.message);});
  if(process.env.BABYLON_DIR) {
    await page.route("https://cdn.babylonjs.com/**",r=>r.fulfill({
      path:path.join(process.env.BABYLON_DIR,path.basename(r.request().url())),
      contentType:"application/javascript"}));
  }
  await page.addInitScript(()=>{
    let api;
    Object.defineProperty(window,"DeskRelays",{get(){return api;},set(v){
      const create=v.create;
      v.create=args=>{
        const desk=create(args);
        const test=window.probe={desk,args,times:[],phases:{},max:0,min:Infinity,
          ids:{},errors:[],peaks:0,heap:0};
        document.getElementById("auto").checked=false;
        const update=desk.update;
        desk.update=dt=>{
          update(dt);
          const seen=new Set();
          const agents=new Set();
          for(const l of desk.active.values()) {
            const {eventId:id}=l.lease;
            const data=l.slot.tile.metadata;
            if(!data || data.eventId!==id || seen.has(id)) test.errors.push("object identity");
            seen.add(id);
            for(const a of [l.a,l.b]) {
              if(agents.has(a.id)) test.errors.push("agent conflict");
              agents.add(a.id);
            }
            (test.phases[id] ||= {})[l.phase]=true;
            if(l.error!==undefined) test.max=Math.max(test.max,l.error);
            if(l.phase==="flight") (test.ids[id] ||= {})[l.lease.hop]=l.lease.source;
          }
          test.peaks=Math.max(test.peaks,seen.size);
          for(const a of args.agents) for(const b of args.agents) if(a!==b)
            test.min=Math.min(test.min,BABYLON.Vector3.Distance(a.root.position,b.root.position));
        };
        args.scene.onAfterRenderObservable.add(()=>{
          if(!desk.busy) return;
          for(const agent of args.agents){
            const view=agent.operator?.expression?.gaze;
            if(!view)continue;
            if(![view.x,view.y,view.brow,view.close].every(Number.isFinite))test.errors.push("invalid gaze");
            if(["anticipate","flight","absorb"].includes(agent.relay?.action)&&view.close)
              test.errors.push("blink during catch");
          }
          test.times.push(args.scene.getEngine().getDeltaTime());
          test.heap=Math.max(test.heap,performance.memory?.usedJSHeapSize||0);
        });
        return desk;
      };
      api=v;
    }});
  });
  // Test a separately assembled, private static build with the same assertions.
  // Intercept its traffic in process so models never leave this machine.
  if(localURL){
    await page.addInitScript(()=>{
      window.deskCollectionManifest={matched:["emma_frost","psylocke","invisible_woman","luna_snow"].map(
        (hero,id)=>({hero,id:id+1,title:"Test rig",kind:"character",stage:"skimpy",file:"fixture.glb"}))};
    });
    await page.route("**/fixture.glb",route=>route.fulfill({
      contentType:"model/gltf-binary",body:fixtureRig()}));
    await page.route("**/private-assets/desk-private.js",route=>route.fulfill({contentType:"text/javascript",body:""}));
    await page.goto(localURL);
  } else if (process.env.DESK_STATIC_DIR) {
    if (process.env.GITHUB_ACTIONS) throw Error("Keep private models out of CI artifacts");
    const root=path.resolve(process.env.DESK_STATIC_DIR);
    await page.route("**/*",r=>{
      const url=new URL(r.request().url());
      if(url.origin!=="https://desk.test")return r.abort();
      const file=path.resolve(root,"."+decodeURIComponent(url.pathname==="/" ? "/index.html" : url.pathname));
      return file.startsWith(root+path.sep) ? r.fulfill({path:file}) : r.abort();
    });
    await page.goto("https://desk.test/");
    await page.waitForFunction(()=>window.probe && probe.args.agents.every(a=>!a.loading && a.operator));
    const looks=await page.evaluate(()=>probe.args.agents.map(a=>({
      valid:a.look===window.deskDefaults[a.id] && a.operator.local,
      bones:a.operator.asset.skeletons[0].bones.length
    })));
    assert.ok(looks.length===4 && looks.every(l=>l.valid && l.bones>15));
    console.log("Prepared joint counts",looks.map(l=>l.bones));
  } else await page.goto(pathToFileURL(path.resolve(__dirname,"../index.html")).href);
  await page.waitForFunction(()=>window.probe && probe.args.agents.every(a=>a.operator));
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll(".controls-group button,.stream-head button")]
    .every(b=>b.getBoundingClientRect().right<=innerWidth+1 && b.getBoundingClientRect().left>=0)),true);
  return page;
}
async function capture(page,tag) {
  if(evidence) await page.screenshot({path:path.join(evidence,tag+".jpg"),quality:87});
}
async function inspectDirector(page,width){
  const state=()=>page.evaluate(()=>{
    const {scene,agents}=probe.args;
    const c=scene.activeCamera;
    return [agents.map(a=>a.look),c.fov,c.minZ,c.upperBetaLimit,c.lowerRadiusLimit,c.upperRadiusLimit,c.targetScreenOffset.y,
      scene.meshes.length,scene.materials.length,
      scene.skeletons.length,scene.textures.length,scene.transformNodes.length,scene.animationGroups.length];
  });
  const before=await state();
  await page.click("#stageOpen");
  const names=await page.locator("#shot option").evaluateAll(all=>all.map(o=>o.value));
  assert.equal(names.length,9);
  for(const preset of names){
    await page.selectOption("#shot",preset);
    await page.waitForTimeout(90);
    assert.ok(await page.evaluate(()=>probe.args.scene.activeCamera.position.y>=.179));
  }
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll("#director button,#director select")]
    .every(e=>e.getBoundingClientRect().right<=innerWidth+1)));
  await page.fill("#intent","side view for 8 seconds");
  await page.press("#intent","Enter");
  assert.equal(await page.inputValue("#shot"),"sideProfile");
  await page.waitForTimeout(1400);
  assert.ok(await page.evaluate(()=>{
    const {scene,agents}=probe.args,c=scene.activeCamera,e=scene.getEngine();
    const origin=agents.find(a=>a.id===document.getElementById("performer").value).root.position;
    const project=y=>BABYLON.Vector3.Project(origin.add(new BABYLON.Vector3(0,y,0)),BABYLON.Matrix.Identity(),
      scene.getTransformMatrix(),c.viewport.toGlobal(e.getRenderWidth(),e.getRenderHeight())).y*innerHeight/e.getRenderHeight();
    return project(1.88)>45&&project(0)<document.getElementById("command").getBoundingClientRect().top;
  }),"Side view hidden behind controls");
  await capture(page,width+"-director");
  await page.click("#stageExit");
  assert.ok(await page.isHidden("#director"));
  assert.deepEqual(await state(),before);
  await page.click("#stageOpen");await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#director"));
  console.log("Director checks",width,names.length);
}
async function run(browser,width,height) {
  const page=await open(browser,width,height);
  await page.click("#team");
  const until=async(phase,progress=0)=>page.waitForFunction(([phase,p])=>
    [...probe.desk.active.values()].some(l=>l.job.id==="evt-1" && l.phase===phase &&
      (!p || l.core.snapshot()?.progress>=p)),[phase,progress],{timeout:27000});
  await until("flight",.23);
  await capture(page,width+"-throw");
  await until("absorb");
  await capture(page,width+"-catch");
  await until("inspect",.29);
  await capture(page,width+"-inspect");
  await page.waitForFunction(()=>!probe.desk.busy,null,{timeout:50000});
  const report=await page.evaluate(()=>{
    const {desk,times,phases,ids,max,min,errors,peaks,heap}=probe;
    const sorted=times.slice().sort((a,b)=>a-b);
    return {metrics:desk.metrics,phases,ids,max,min,errors,peaks,heap,
      frames:times.length,fps:1000*times.length/times.reduce((s,x)=>s+x,0),
      p95:sorted[Math.ceil(.95*sorted.length)-1],quality:document.getElementById("btnQuality").textContent};
  });
  console.log(width,JSON.stringify(report));
  assert.deepEqual(page.errors,[]);
  assert.deepEqual(report.errors,[]);
  assert.equal(report.metrics.completed,2);
  assert.equal(report.metrics.recovered,0);
  assert.equal(report.peaks,2);
  assert.ok(report.min>=.685);
  assert.ok(report.max<.035);
  assert.deepEqual(Object.values(report.ids["evt-1"]),["momentum","market","risk"]);
  assert.deepEqual(Object.values(report.ids["evt-2"]),["risk"]);
  for(const id of ["evt-1","evt-2"]) for(const phase of ["pickup","flight","absorb","inspect","docked"])
    assert.ok(report.phases[id][phase]);
  await page.click("#overview");
  await page.click(".agent-row");
  await page.click("#overview");
  await page.click("#openBrief");
  assert.equal(await page.locator("#reports article").count(),4);
  assert.equal(await page.locator("#reports small").filter({hasText:"evt-1"}).count(),3);
  assert.ok(await page.evaluate(()=>document.querySelector("#briefing").scrollWidth<=document.querySelector("#briefing").clientWidth));
  await capture(page,width+"-briefing");
  await page.getByRole("button",{name:"Review",exact:true}).first().click();
  await page.waitForFunction(()=>document.body.classList.contains("cinematic") &&
    !document.getElementById("briefCaption").hidden);
  await page.waitForTimeout(850);
  await capture(page,width+"-review");
  await page.click("#leaveCinema");
  assert.ok(await page.isHidden("#briefCaption"));
  await page.click("#openBrief");
  if(width===390){
    await page.getByRole("button",{name:"Review relay",exact:true}).click();
    for(const name of ["Diamond","Emerald","Amethyst"]){
      await page.waitForFunction(n=>document.getElementById("briefCaption").textContent.startsWith(n)&&
        document.getElementById("filmCaption").textContent.startsWith(n),name,{timeout:12000});
    }
    await page.click("#leaveCinema");
    await page.click("#openBrief");
  }
  if(process.env.DESK_STATIC_DIR && width===390){
    // Drive real linked jaw nodes with mock local speech events, no audio.
    await page.evaluate(()=>{
      Object.defineProperty(window,"speechSynthesis",{value:{
        getVoices:()=>[{localService:true,lang:"en-US"}],
        speak(u){u.onstart();u.onboundary();},cancel(){probe.silenced=true;}
      }});
      Object.defineProperty(window,"SpeechSynthesisUtterance",{value:class{}});
    });
    await page.locator("#reports article").filter({hasText:"scenario range"}).first().getByText("Read aloud").click();
    await page.waitForFunction(()=>probe.args.agents.some(a=>a.response.mouth>0 &&
      a.operator.joint.src_jaw?.rotationQuaternion.x>.001));
    await page.click("#leaveCinema");
    await page.waitForFunction(()=>probe.silenced && probe.args.agents.every(a=>!a.response.mouth));
    await page.click("#openBrief");
  }
  await page.click("#forgetBrief");
  assert.equal(await page.locator("#reports article").count(),0);
  await page.click("#briefing form button");
  await inspectDirector(page,width);
  await page.click("#btnQuality");
  await page.check("#reduce");
  await page.click("#btnRisk");
  assert.ok(await page.evaluate(()=>!probe.desk.busy && document.getElementById("logList").innerText.includes("text only")));
  assert.deepEqual(page.errors,[]);
  await page.close();
}

// Exercise the extended control layout in public CI without a wardrobe file.
function checkWristPivots() {
  const {Vector3:V,Quaternion:Q,TransformNode}=BABYLON;
  const {scene,solve}=probe.args;
  const joint={};
  function bone(name,parent,x=0,y=0,z=0) {
    const node=joint[name]=new TransformNode(name,scene);
    node.parent=parent;
    node.position.set(x,y,z);
    node.rotationQuaternion=Q.Identity();
    return node;
  }
  const root=bone("TestRoot",null,2,0,-3);
  root.rotationQuaternion=null;
  root.rotation.y=1.7;
  const spine=bone("Spine",root,0,1.322);
  bone("Head",spine,0,.22);
  bone("src_pelvis",root,0,1);
  const sides=[["Right","l",1],["Left","r",-1]];
  for(const [side,key,sign] of sides){
    const arm=bone(side+"UpperArm",spine,.165*sign,.063,-.046);
    const elbow=bone(side+"Forearm",arm,0,-.243);
    const hand=bone(side+"Hand",elbow,0,-.328);
    const wrist=bone("src_hand_"+key,hand,0,.065);
    bone("src_middle_01_"+key,wrist,0,-.083);
  }
  const agent={root,id:"ruby",relay:{yawHead:0,pitch:0},strideSpeed:0,
    forearmR:joint.RightForearm,hand:joint.RightHand};
  const position=node=>{node.computeWorldMatrix(true);return node.getAbsolutePosition().clone();};
  const equal=(a,b,label)=>{
    if(!(V.Distance(a,b)<1e-5))throw Error(label);
  };
  try{
    const rest=position(joint.src_middle_01_l);
    const expression=DeskExpression.bind(agent,joint);
    agent.operator={joint,expression};
    equal(rest,position(joint.src_middle_01_l),"Bind pose changed");
    if(!expression.measure)throw Error("Lost measured contact");
    for(const [x,y,z] of [[.34,1.29,.43],[.19,1.32,.37],[.15,1.47,.43],
                          [.17,1.43,.40],[.10,1.49,.36],[-.04,1.26,.36]]){
      const goal=DeskPose.nearby(agent,x,y,z);
      for(const weight of [.25,.5,1]){
        const palm=DeskPose.perform(agent,goal,weight,goal,1/30,solve);
        if(weight===1)equal(palm,goal,"Palm lost a reachable target");
        joint.LeftHand.rotationQuaternion=Q.RotationYawPitchRoll(.3,.8*weight,-.5);
        for(const [side,key] of sides){
          const elbow=joint[side+"Forearm"];
          const end=V.TransformCoordinates(new V(0,-.263,0),elbow.computeWorldMatrix(true));
          equal(position(joint["src_hand_"+key]),end,"Wrist separated from forearm");
        }
      }
    }
    const contact=DeskPose.palm(agent);
    joint.src_middle_01_l.position.x+=.1;
    if(V.Distance(contact,DeskPose.palm(agent))<.07)throw Error("Knuckle motion ignored");
  }finally{root.dispose();}
}

function fixtureRig(){
  // Attach the original three-block test geometry to the exact v1 driver.
  const core=require("../rig-lab/rig-lab-core.js");
  const bytes=Buffer.from(core.createOriginalTestRigGlb());
  const g=core.validateGlbBuffer(bytes).json;
  const {nodes,skins,scenes}=require("./fixture-rig.cjs")();
  Object.assign(g,{nodes,skins,scenes,animations:[]});
  return Buffer.from(core.packGlb(g,bytes.subarray(28+bytes.readUInt32LE(12))));
}

async function directorWardrobe(browser){
  const server=require("../tools/serve-local.cjs").serve(0);
  await require("node:events").once(server,"listening");
  try{
    const page=await open(browser,390,844,"http://127.0.0.1:"+server.address().port+"/");
    const resources=()=>page.evaluate(()=>{
      const s=probe.args.scene;
      return [s.meshes,s.skeletons,s.textures,s.materials,s.transformNodes].map(a=>a.length);
    });
    const before=await resources();
    await page.click("#stageOpen");
    await page.fill("#intent","jacket off");
    await page.press("#intent","Enter");
    await page.waitForFunction(()=>probe.args.agents[0].operator.local);
    console.log("Local arrivals",await page.evaluate(require("./arrival-probe.cjs")));
    await page.click("#stageExit");
    await page.waitForFunction(()=>probe.args.agents.every(a=>!a.loading && a.look==="standard"));
    assert.deepEqual(await resources(),before);
    assert.deepEqual(page.errors,[]);
    await page.close();
    console.log("Director swapped and restored a local test rig.");
  }finally{server.close();}
}

function checkSecondaryContact(){
  const {scene}=probe.args,{Vector3:V,Quaternion:Q,TransformNode}=BABYLON;
  const root=new TransformNode("volume-test",scene);
  const make=(name,x,y,z,parent=root)=>{
    const n=new TransformNode(name,scene);
    n.parent=parent;n.position.set(x,y,z);n.rotationQuaternion=Q.Identity();return n;
  };
  try{
    const rib=make("Spine",0,0,0),head=make("Head",0,.22,0);
    const parent=make("hair",.16,.1,0),tip=make("end",0,0,.1,parent);
    const solver=DeskSecondaryContact.bind({Spine:rib,Head:head},[{bones:[parent,tip]}]);
    for(const hz of [20,30,60,120]){
      let corrections=0;
      for(let i=0;i<hz;i++){
        root.rotation.y=i/hz;
        rib.position.x=head.position.x=.085*Math.sin(Math.PI*i/hz);
        parent.rotationQuaternion.copyFrom(Q.Identity());
        solver.step(1/hz,false);
        tip.computeWorldMatrix(true);
        const end=tip.getAbsolutePosition(),base=parent.getAbsolutePosition();
        if(Math.abs(V.Distance(base,end)-.1)>1e-5)throw Error("Stretched secondary link");
        const mid=V.Center(base,end),nearest=V.Zero();
        DeskSecondaryContact.closest(mid,rib.getAbsolutePosition(),head.getAbsolutePosition(),nearest);
        if(V.Distance(mid,nearest)<.10099)throw Error("Hair crossed moving shoulder at "+hz);
        if(solver.stats.corrected)corrections++;
      }
      if(!corrections)throw Error("Missing secondary response");
      parent.rotationQuaternion.copyFrom(Q.Identity());
      solver.step(1/hz,true);
      if(parent.rotationQuaternion.w!==1)throw Error("Residual correction with reduced motion");
    }
  }finally{root.dispose();}
}

async function wardrobe(browser) {
  const page=await open(browser,390,844);
  await page.check("#reduce");
  await page.evaluate(checkWristPivots);
  await page.evaluate(checkSecondaryContact);
  const checked=await page.evaluate(()=>{
    // Exercise Babylon's actual slerp implementation across the q/-q seam.
    const Q=BABYLON.Quaternion,rig={};
    const names=["Head","LeftUpperArm","LeftForearm","RightUpperArm","RightForearm","RightHand"];
    for(const name of names)rig[name]={rotationQuaternion:Q.Identity()};
    const recover=DeskPresence.recovery(rig,Q);
    const set=q=>{for(const name of names)rig[name].rotationQuaternion.copyFrom(q);};
    const hand=rig.RightHand.rotationQuaternion;
    const pose=Q.RotationYawPitchRoll(.8,-1,.4);
    set(pose);recover(.02,true,false);
    set(pose.scale(-1));recover(.02,true,false);
    set(Q.Identity());recover(.02,false,false);
    if(!(Math.abs(Q.Dot(hand,pose))>.999))throw Error("Release snapped or spun");
    set(pose);recover(.02,true,false);
    if(Math.abs(Q.Dot(hand,pose))<.999999)throw Error("Reacquired contact delayed");
    for(let i=0;i<18;i++){set(Q.Identity());recover(.02,false,false);}
    if(hand.w!==1)throw Error("Residual correction");
    for(const hz of [20,30,60,120]){
      const update=DeskPresence.recovery(rig,Q);
      const dt=1/hz;
      set(Q.Identity());update(dt,false,false,"idle");
      for(let i=0;i<hz;i++){
        const last=hand.clone(),id=Math.floor(i*10/hz);
        set(Q.RotationYawPitchRoll(id%2?-.75:.75,0,0).scale(i%2?-1:1));
        update(dt,false,false,"transition"+id);
        const angle=2*Math.acos(Math.min(1,Math.abs(Q.Dot(last,hand))));
        if(!Number.isFinite(angle)||angle>14*dt)throw Error("Interrupted blend "+hz+" Hz");
      }
      for(let i=0;i<hz;i++){set(Q.Identity());update(dt,false,false,"idle");}
      if(hand.w!==1)throw Error("Blend failed to settle at "+hz+" Hz");
    }
    // Sample without advancing the simulation or mutating active joints.
    let count=0;
    for(const clip of Object.values(window.deskIdles || {})) {
      const j={};
      for(const name of Object.keys(clip.tracks))j[name]={rotationQuaternion:BABYLON.Quaternion.Identity()};
      const sample=DeskIdle.bind(clip,j);
      if(!sample)throw Error("Rejected idle profile");
      const reset=()=>Object.values(j).forEach(b=>b.rotationQuaternion.set(0,0,0,1));
      const angle=()=>Math.max(...Object.values(j).map(b=>2*Math.acos(Math.min(1,Math.abs(b.rotationQuaternion.w)))));
      let peak=0;
      for(let i=0;i<clip.frames+2;i++){
        reset();sample(1/clip.rate,{state:"idle"},false);
        peak=Math.max(peak,angle());
      }
      if(!(peak>.001&&peak<.27))throw Error("Invalid idle amplitude");
      for(const [a,reduced] of [[{state:"reach"},false],[{state:"idle",relay:{}},false],[{state:"idle"},true]]){
        reset();sample(.05,{state:"idle"},false);
        reset();sample(.05,a,reduced);
        if(angle()!==0)throw Error("Idle overrides interaction");
      }
      count++;
    }
    return count;
  });
  console.log("Sampled idle bindings",checked);
  await page.click("#openRoster");
  const target=await page.inputValue("#targetAgent");
  const identity=()=>page.evaluate(id=>{
    const a=probe.args.agents.find(a=>a.id===id);
    return [a.name,a.role];
  },target);
  const initial=await identity();
  const counts=()=>page.evaluate(()=>{
    const s=probe.args.scene;
    return [s.skeletons.length,s.meshes.length,s.materials.length,s.textures.length,
      s.transformNodes.length,s.animationGroups.length];
  });
  const base=await counts();
  const styles=["cool","brisk","strut"];
  if(await page.isVisible("#chooseMotion")){
    const upload=data=>page.setInputFiles("#motionFile",{name:"cycles.json",
      mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
    await upload({walk:[]});
    await page.waitForFunction(()=>document.getElementById("motionSource").textContent.includes("valid cycles"));
    assert.equal(await page.locator('#walkStyle option[value="game"]').count(),0);
    const tracks=Array.from({length:14},()=>Array(32).fill(0));
    await upload({walk:tracks,run:tracks});
    await page.waitForFunction(()=>document.getElementById("chooseMotion").hidden);
    assert.equal(await page.inputValue("#walkStyle"),"game");
  }
  styles.push("game");
  for(const style of styles){
    await page.selectOption("#walkStyle",style);
    assert.equal(await page.evaluate(id=>probe.args.agents.find(a=>a.id===id).walkStyle,target),style);
  }
  const buttons=page.locator("#looks button"),count=await buttons.count();
  assert.ok(count>0);
  for(let i=0;i<count;i++){
    const b=buttons.nth(i), key=await b.getAttribute("data-key");
    await b.click();
    await page.waitForFunction(([id,key])=>{
      const a=probe.args.agents.find(a=>a.id===id);
      return !a.pendingLook && !a.loading && a.look===key &&
        a.operator.local===(key!=="standard") && !!a.operator.joint.RightHand &&
        !!a.operator.idle===!!window.deskIdles?.[key];
    },[target,key]);
    assert.deepEqual(await identity(),initial);
    assert.equal((await counts())[0],base[0],"A replaced skeleton stayed in the scene");
  }
  // Return to exactly the starting roster before comparing owned resources.
  await page.locator('#looks [data-key="'+(await page.evaluate(id=>window.deskDefaults?.[id]||"standard",target))+'"]').click();
  await page.waitForFunction(id=>{
    const a=probe.args.agents.find(a=>a.id===id);
    return !a.loading&&!a.pendingLook&&a.look===(window.deskDefaults?.[id]||"standard");
  },target);
  const after=await counts();
  console.log("Scene resources",base,after);
  assert.deepEqual(after,base);
  await page.click("#closeRoster");
  await page.uncheck("#reduce");
  await page.click("#openRoster");
  await page.click("#lookFollow");
  assert.ok(await page.isVisible("#leaveCinema"));
  const originalFov=await page.evaluate(()=>probe.args.scene.activeCamera.fov);
  await page.click("#sideView");
  await page.waitForFunction(()=>Math.abs(probe.args.scene.activeCamera.fov-.62)<.01);
  assert.equal(await page.getAttribute("#sideView","aria-pressed"),"true");
  for(const width of [360,390,430]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>{
      const boxes=Array.from(document.querySelectorAll("#filmBar button"),e=>e.getBoundingClientRect());
      return boxes.every((b,i)=>b.width>0 && b.left>=0 && b.right<=innerWidth+1 &&
        (!i || boxes[i-1].right<=b.left));
    }),"Cinema controls at "+width);
  }
  await capture(page,"side-view");
  // Emulate an orbit after a real pointer press. The automatic tracking
  // angle must yield, while a deliberate mode change cancels the override.
  await page.mouse.move(205,452);
  await page.mouse.down();
  await page.mouse.move(261,450,{steps:4});
  await page.mouse.up();
  const changed=await page.evaluate(()=>{
    const c=probe.args.scene.activeCamera;
    c.inertialAlphaOffset=0;
    return c.alpha+=.38;
  });
  await page.waitForTimeout(320);
  assert.ok(Math.abs((await page.evaluate(()=>probe.args.scene.activeCamera.alpha))-changed)<.01);
  await page.setViewportSize({width:390,height:844});
  await page.click("#portrait");
  assert.equal(await page.getAttribute("#sideView","aria-pressed"),"false");
  assert.equal(await page.evaluate(()=>probe.args.scene.activeCamera.fov),originalFov);
  await page.waitForFunction(()=>probe.args.scene.activeCamera.radius<.9);
  assert.ok(await page.evaluate(()=>{
    const c=probe.args.scene.activeCamera;
    return c.minZ<.1&&[...document.querySelectorAll("#filmBar button")].every(b=>
      b.getBoundingClientRect().left>=0&&b.getBoundingClientRect().right<=innerWidth+1);
  }));
  await capture(page,"portrait");
  await page.click("#portrait");
  await page.waitForFunction(()=>probe.args.scene.activeCamera.radius>2);
  await page.click("#portrait");
  await page.click("#leaveCinema");
  assert.ok(await page.evaluate(()=>probe.args.scene.activeCamera.lowerRadiusLimit===2.8));
  assert.deepEqual(page.errors,[]);
  await page.close();
  console.log("Wardrobe choices verified, including fallback",count);
}

async function faults(browser) {
  const page=await open(browser,390,844);
  await page.click("#team");
  await page.waitForFunction(()=>probe.desk.active.size===2);
  await capture(page,"parallel");
  await page.click("#cancelRelay");
  await page.waitForFunction(()=>!probe.desk.busy);
  assert.equal(await page.evaluate(()=>probe.desk.metrics.recovered),2);
  await page.click("#btnRisk");
  // Displace the loaded GLB hand, not the catch target or the core's verdict.
  await page.waitForFunction(()=>[...probe.desk.active.values()].some(l=>l.phase==="flight"));
  await page.evaluate(()=>{
    const op=probe.args.agents.find(a=>a.id==="amethyst").operator;
    // Move only a source knuckle when available. A check against the
    // unchanged driver wrist would incorrectly register a successful catch.
    const hand=op.joint.src_middle_01_l||op.joint.RightHand;
    if(op.joint.src_middle_01_l&&!op.expression?.measure)throw Error("Missing anatomical palm");
    hand.position.x+=.4;
  });
  await page.waitForFunction(()=>!probe.desk.busy);
  assert.ok(await page.evaluate(()=>document.getElementById("logList").innerText.includes("missed-catch")));
  await page.evaluate(()=>{
    const j=probe.args.agents.find(a=>a.id==="amethyst").operator.joint;
    (j.src_middle_01_l||j.RightHand).position.x-=.4;
  });
  await page.click("#btnRisk");
  await page.waitForFunction(()=>probe.desk.active.size===1);
  await page.evaluate(()=>{
    const now=performance.now.bind(performance);
    performance.now=()=>now()+23000;
    // Poll before Babylon sees the synthetic gap so lease expiry wins the race.
    probe.desk.before();
    const lane=[...probe.desk.active.values()][0];
    if (lane.phase!=="return" || lane.reason!=="lease-timeout") throw Error("lost timed-out lease");
  });
  await page.waitForFunction(()=>!probe.desk.busy);
  assert.ok(await page.evaluate(()=>document.getElementById("logList").innerText.includes("lease-timeout")));
  await page.click("#btnRisk");
  await page.waitForFunction(()=>probe.desk.active.size===1);
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.ok(await page.evaluate(()=>!probe.desk.busy && !probe.args.agents.some(a=>a.relay) &&
    !probe.args.scene.meshes.some(m=>m.metadata?.eventId)));
  assert.deepEqual(page.errors,[]);
  await page.close();
  console.log("Cancel, displaced hand landmark, lease expiry and hidden-page checks passed.");
}

async function interaction(browser) {
  const page=await open(browser,390,844);
  // Another lane can finish its recovery after the requested late stop.
  // Retain every receipt in this test only, including simultaneous writes.
  await page.evaluate(()=>{
    const metrics=probe.desk.metrics;
    const receipts=probe.receipts=[];
    let last=metrics.last;
    Object.defineProperty(metrics,"last",{
      get:()=>last,
      set(value){last=value;receipts.push(value);}
    });
  });
  await page.click("#team");
  // Project the chart on the frame that reaches inspection. A second
  // browser round trip can consume most of the tap window under load.
  const target=await page.evaluate(async()=>{
    const scene=probe.args.scene,engine=scene.getEngine();
    const deadline=performance.now()+30000;
    while(performance.now()<deadline){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const l=[...probe.desk.active.values()].find(l=>l.job.id==="evt-1");
      if(l?.phase!=="inspect" || l.core.snapshot().progress<=.38)continue;
      const layer=scene.getMeshByName(l.slot.tile.name.replace("-signal","-layer0"));
      const v=scene.activeCamera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight());
      const p=BABYLON.Vector3.Project(layer.getAbsolutePosition(),BABYLON.Matrix.Identity(),
        scene.getTransformMatrix(),v);
      return {x:p.x*innerWidth/engine.getRenderWidth(),y:p.y*innerHeight/engine.getRenderHeight()};
    }
    throw Error("No inspection frame for evt-1");
  });
  await page.touchscreen.tap(target.x,target.y);
  await page.waitForFunction(()=>[...probe.desk.active.values()].some(l=>l.job.id==="evt-1" && l.slot.pinned()),null,{timeout:1700});
  await page.waitForTimeout(1100);
  assert.ok(await page.evaluate(()=>[...probe.desk.active.values()].some(l=>l.job.id==="evt-1" && l.phase==="inspect" && l.slot.pinned())));
  // Click on the observed dock frame, even on a slow software renderer.
  await page.waitForFunction(()=>{
    if(![...probe.desk.active.values()].some(l=>l.phase==="docked" && l.job.id==="evt-1"))return false;
    document.getElementById("cancelRelay").click();
    return true;
  });
  await page.waitForFunction(()=>!probe.desk.busy);
  assert.deepEqual(await page.evaluate(()=>probe.receipts.filter(r=>r.id==="evt-1")),
    [{id:"evt-1",status:"stopped-after-dock",station:"market",hops:1}]);
  await page.setViewportSize({width:844,height:390});
  await page.click("#overview");
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll(".controls-group button")].every(b=>
    b.getBoundingClientRect().right<=innerWidth+1)));
  const burst=await page.evaluate(()=>{
    const sim={id:"burst",type:"risk.alert",mode:"simulation",payload:{riskLevel:.8}};
    const first=probe.desk.enqueue(sim),duplicate=probe.desk.enqueue(sim);
    const live=probe.desk.enqueue({...sim,id:"bad",mode:"live"});
    for(let i=0;i<24;i++) document.getElementById("btnMomentum").click();
    return {first,duplicate,live,jobs:probe.desk.jobs.size};
  });
  assert.deepEqual(burst,{first:true,duplicate:false,live:false,jobs:8});
  await page.waitForFunction(()=>probe.desk.active.size===2);
  assert.ok(await page.evaluate(()=>{
    const cancel=document.getElementById("cancelRelay");
    if(cancel.disabled)return false;
    cancel.click();
    return true;
  }),"Cancel must work on the first active frame");
  await page.waitForFunction(()=>!probe.desk.busy);
  assert.deepEqual(await page.evaluate(()=>probe.errors),[]);
  assert.deepEqual(page.errors,[]);
  await page.close();
  console.log("Chart tap, late cancel, landscape, burst limit and duplicate checks passed.");
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:["--enable-unsafe-swiftshader","--enable-precise-memory-info"]});
  try {
    if(!process.env.DESK_STATIC_DIR)await directorWardrobe(browser);
    for(const width of [390,1200]) await run(browser,width,width===390 ? 844 : 760);
    await faults(browser);
    await interaction(browser);
    await wardrobe(browser);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
