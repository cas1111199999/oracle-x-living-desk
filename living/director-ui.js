// The private endpoint is data-only. Neither manifests nor packets execute code.
(function(root){
  "use strict";
  async function catalog(env){
    const legacy=env.deskCollectionManifest;
    if(!env.deskCatalogUrl&&!env.deskPrivate&&!legacy&&!env.deskCatalog)return;
    try{
      const url=new URL(env.deskCatalogUrl||"./private-assets/private-catalog.json",location.href);
      if(url.origin!==location.origin&&url.protocol!=="https:")throw Error("HTTPS required");
      let data=env.deskCatalogUrl?await (async()=>{
        const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(8000)});
        if(!r.ok)throw Error("Catalog unavailable");
        const text=await r.text();
        if(text.length>2000000)throw Error("Oversized catalog");
        return JSON.parse(text);
      })():env.deskPrivate;
      const entries=[],voices=Object.create(null),keys=new Set((env.deskLooks||[]).map(row=>row[0]));
      // Older reviewed manifests use paths relative to the page and numeric
      // IDs. New catalogs resolve media relative to private-catalog.json.
      if(!data)data=legacy||{};
      const modern=Array.isArray(data.assets),base=modern||env.deskCatalogUrl?url:new URL(location.href);
      const rows=modern?data.assets:(data.matched||Object.values(data.byHero||{}).flat());
      const add=item=>{
        if(!item||typeof item!=="object")return;
        const key=String(item.key??item.id),raw=item.url||item.file;
        if(typeof raw!=="string"||!/^(?:mod-[\w-]+|private-[a-f0-9]{16}|[0-9]+)$/.test(key)||
          !/^[a-z][a-z0-9_]{0,60}$/.test(item.hero)||keys.has(key))return;
        let u;
        try{u=new URL(raw,base);}catch{return;}
        if(u.origin!==base.origin||u.username||u.password||!/^https?:$/.test(u.protocol))return;
        const title=String(item.title||item.hero).slice(0,90);
        if((item.type==="model"||item.kind==="character")&&/\.glb$/i.test(u.pathname))
          entries.push([key,item.hero,title,u.href,null,item]);
        else if((item.type==="voice"||item.kind==="audio")&&/\.(wav|ogg|mp3)$/i.test(u.pathname))
          (voices[item.hero] ||= []).push({title,url:u.href});
        else return;
        keys.add(key);
      };
      for(const item of rows.slice(0,4096))add(item);
      if(!modern&&!env.deskCatalogUrl)for(const row of env.deskCatalog||[]){
        if(!Array.isArray(row)||keys.has(row[0])||typeof row[3]!=="string")continue;
        const u=new URL(row[3],base);
        if(u.origin!==base.origin||!/^https?:$/.test(u.protocol)||!/.+\.glb$/i.test(u.pathname))continue;
        entries.push([row[0],row[1],row[2],u.href]);
        keys.add(row[0]);
      }
      if(data.motion&&!env.deskLocomotion)env.deskLocomotion=data.motion;
      env.deskAssetOrigin=url.origin;
      env.deskLooks=[...(env.deskLooks||[]),...entries];
      env.deskVoices={...env.deskVoices,...voices};
    }catch{document.getElementById("motionSource").textContent="Private catalog unavailable";}
  }
  function attach(ctx){
    const {agents,camera,canvas,relays,log}=ctx;
    const el=id=>document.getElementById(id);
    const actor=el("performer"),shot=el("shot"),outfit=el("outfit");
    const feedback=t=>el("feedback").textContent=t;
    const cam=DeskCameraDirector.create({camera,canvas,panel:el("command")});
    const current=()=>agents.find(a=>a.id===actor.value)||agents[0];
    const hero=a=>root.deskLooks?.find(row=>row[0]===a.look)?.[5]?.hero||DeskVariantCatalog.DEFAULT_OPERATOR_HEROES[a.id];
    let snapshot,recognition,addon;
    const restore=a=>{
      const saved=a.savedLook;
      if(!saved)return;
      if(a.relay||a.visualReach||a.state==="reach"){
        a.pendingLook=null;a.restoreAfterContact=true;
        return;
      }
      a.restoreAfterContact=false;
      a.pendingLook=null;a.ticket++;a.lookEpoch=(a.lookEpoch||0)+1;
      if(saved.operator!==a.operator){
        a.operator.asset.dispose();
        a.operator=saved.operator;
        a.operator.asset.addAllToScene();
        a.shoulderR.position.copyFrom(saved.shoulder);
        a.forearmR.position.copyFrom(saved.forearm);
        a.hand.position.copyFrom(saved.hand);
        a.operator.sync();
      }
      a.look=saved.look;
      a.savedLook=null;
    };
    function swap(id,key){
      const a=agents.find(x=>x.id===id);
      if(!a)return;
      a.restoreAfterContact=false;
      if(a.savedLook&&a.savedLook.look===key)return restore(a);
      if(key===a.look&&!a.savedLook)return;
      if(!a.savedLook)a.savedLook={operator:a.operator,look:a.look,shoulder:a.shoulderR.position.clone(),
        forearm:a.forearmR.position.clone(),hand:a.hand.position.clone()};
      a.pendingLook=key;
    }
    const director=DeskGoonDirector.create({agents,cameraDirector:cam,swapWardrobe:swap,onLog:log,
      onPacket:msg=>addon?.packet(msg),onCountdown:c=>el("timer").textContent=c?.remaining?Math.ceil(c.remaining)+" s":""});
    for(const a of agents)actor.add(new Option(a.name,a.id));
    for(const [id,spec] of Object.entries(DeskCameraDirector.PRESETS))shot.add(new Option(spec.label,id));
    for(const name of DeskGoonDirector.STAGES)outfit.add(new Option(name[0].toUpperCase()+name.slice(1),name));
    for(const [key,items] of Object.entries(root.deskVoices||{}))director.registerVoicePack(key,items);
    addon=root.DeskStudio?.create({...ctx,feedback,cam,current,hero,director});
    function select(){
      outfit.value=director.getStage(actor.value);
      cam.setSpeaker(actor.value);
      addon?.select?.();
    }
    function enter(){
      if(relays.reduced)return log("Director","Turn off Less motion to use the director.");
      if(snapshot||agents.some(a=>a.loading||a.pendingLook||a.restoreAfterContact))return;
      ctx.leave();
      actor.value=(ctx.focused()||agents[0]).id;
      snapshot={target:camera.target.clone()};
      for(const k of ["alpha","beta","radius","fov","lowerRadiusLimit","upperRadiusLimit","upperBetaLimit","minZ"])snapshot[k]=camera[k];
      for(const a of agents){
        const map={};
        for(const row of root.deskLooks||[])if(row[5]?.hero===hero(a))map[row[5].stage] ||= row[0];
        director.registerVariants(a.id,map);
      }
      camera.lowerRadiusLimit=.65;camera.upperRadiusLimit=80;camera.minZ=.04;
      document.body.classList.add("directing");el("director").hidden=false;
      director.enter({preset:"sideProfile"});shot.value=cam.preset;select();
      el("stageExit").focus();
    }
    function exit(){
      if(!snapshot)return;
      recognition?.abort();recognition=null;
      addon?.stop();director.exit();agents.forEach(restore);
      camera.target.copyFrom(snapshot.target);delete snapshot.target;
      Object.assign(camera,snapshot);snapshot=null;
      camera.inertialAlphaOffset=camera.inertialBetaOffset=camera.inertialRadiusOffset=0;
      document.body.classList.remove("directing");el("director").hidden=true;
      el("stageOpen").focus();
    }
    function send(text){
      if(!snapshot||!text.trim())return;
      const result=director.sendCommand(text,actor.value);
      if(!director.active)return exit();
      if(!addon?.command(text))feedback(result.handled?"Cue accepted":result.forwardedToServer?"Sent locally":"Try group orbit or side view");
      select();shot.value=cam.preset;
    }
    el("stageOpen").onclick=enter;el("stageExit").onclick=exit;
    actor.onchange=select;
    shot.onchange=()=>cam.setPreset(shot.value);
    outfit.onchange=()=>{
      feedback(director.setStage(actor.value,outfit.value)?"Stage selected":"No matching local variant or layer");
      select();
    };
    el("connect").onclick=()=>{if(director.wsStatus==="connected")director.disconnect();else director.connect();};
    el("command").onsubmit=e=>{e.preventDefault();send(el("intent").value);el("intent").value="";};
    el("listen").onclick=()=>{
      const Rec=root.SpeechRecognition||root.webkitSpeechRecognition;
      if(!Rec||!("processLocally" in Rec.prototype))return feedback("Local speech recognition unavailable. Use text.");
      recognition?.abort();
      const rec=recognition=new Rec();rec.processLocally=true;rec.lang="en-US";
      rec.onresult=e=>{if(rec===recognition)send(e.results[0][0].transcript);};
      rec.onerror=()=>feedback("Check microphone and offline language pack.");
      rec.start();feedback("Listening locally…");
    };
    root.addEventListener("keydown",e=>{if(e.key==="Escape")exit();});
    document.addEventListener("visibilitychange",()=>{if(document.hidden)exit();});
    for(const event of ["pointerdown","pointermove","wheel"])canvas.addEventListener(event,e=>{
      if(snapshot&&(event!=="pointermove"||e.buttons))cam.notifyUserTouch();
    },{passive:true});
    // Enforce the floor after pointer inertia as well as during interpolation.
    ctx.scene.onBeforeRenderObservable.add(()=>{
      if(snapshot)camera.upperBetaLimit=DeskCameraDirector.safeBeta(1.88,camera.target.y,camera.radius,.185);
    });
    return {get active(){return !!snapshot;},exit,
      animate(dt){if(snapshot){director.pump();addon?.step(dt);}},
      step(dt){
        for(const a of agents)if(a.restoreAfterContact)restore(a);
        if(!snapshot)return false;
        if(relays.reduced||!director.active){exit();return false;}
        director.step(dt,false);
        cam.update(dt,current(),agents,false);
        camera.upperBetaLimit=DeskCameraDirector.safeBeta(1.88,camera.target.y,camera.radius,.185);
        camera.beta=Math.min(camera.beta,camera.upperBetaLimit);
        shot.value=cam.preset;outfit.value=director.getStage(actor.value);
        const label=director.wsStatus==="connected"?"Disconnect":director.wsStatus==="offline"?"Connect local":director.wsStatus;
        if(el("connect").textContent!==label)el("connect").textContent=label;
        return true;
      }};
  }
  root.DeskDirectorUI={catalog,attach};
})(globalThis);
