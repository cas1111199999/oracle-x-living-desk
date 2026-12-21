// Presentation-only packets. No command can select a file, execute source,
// move an operator root, transfer custody or emit a simulation event.
(function(root){
  "use strict";
  const bones=new Set(["Head","Spine","LeftUpperArm","LeftForearm","RightUpperArm","RightForearm","LeftHand","RightHand"]);
  function accept(msg,last,now){
    if(msg?.type!=="motion"||!Number.isSafeInteger(msg.seq)||msg.seq<=last||
       !Number.isFinite(msg.time)||now-msg.time>50||msg.time>now+5||!Array.isArray(msg.pose)||
       !msg.pose.length||msg.pose.length>bones.size)return false;
    return msg.pose.every(row=>Array.isArray(row)&&row.length===5&&bones.has(row[0])&&
      row.slice(1).every(Number.isFinite)&&Math.abs(Math.hypot(...row.slice(1))-1)<.01);
  }
  function create(ctx){
    const {scene,director,agents,current,hero,feedback,solve}=ctx,B=BABYLON;
    const group=DeskChoreo.create(ctx),poses=new Map(),last=new Map();
    const el=id=>document.getElementById(id);
    let mic=false,prop=null,generation=0;
    function drop(){
      generation++;
      if(prop){prop.mesh.dispose(false,true);prop.actor.stageContact=null;prop=null;}
    }
    async function spawn(kind,actor){
      if(!["orb","cube"].includes(kind))return;
      drop();group.stop();
      const id=generation;
      feedback("Preparing "+kind);
      await new Promise(r=>requestAnimationFrame(r));
      if(id!==generation||!director.active)return;
      const mesh=kind==="orb"?B.MeshBuilder.CreateSphere("Stage orb",{diameter:.16,segments:16},scene):
        B.MeshBuilder.CreateBox("Stage cube",{size:.15},scene);
      mesh.material=new B.PBRMaterial("Stage finish",scene);
      mesh.material.metallic=.36;mesh.material.roughness=.24;
      mesh.material.albedoColor=B.Color3.FromHexString("#32e7bc");
      mesh.material.emissiveColor=B.Color3.FromHexString("#0b5241");
      mesh.isPickable=false;
      const socket=new B.TransformNode("grip",scene);socket.parent=mesh;socket.position.y=-.08;
      mesh.metadata={affordances:["grip"]};
      prop={mesh,socket,actor,time:0};feedback("Prop ready");
    }
    const cursor=new Map();
    function voice(index){
      const a=current(),bank=director.getVoicePack(hero(a));
      if(!bank.length)return feedback("No voice pack for this look");
      const n=index==null?(cursor.get(hero(a))||0)%bank.length:index;
      if(!bank[n])return feedback("Select a clip from 1 to "+bank.length);
      cursor.set(hero(a),n+1);
      DeskVoice.play(a,bank[n],s=>feedback(s+" · "+(n+1)+" / "+bank.length));
    }
    el("speak").onclick=()=>voice();
    el("barge").onclick=async()=>{
      mic=!mic;
      try{await DeskVoice.monitor(mic);}catch{mic=false;feedback("Microphone unavailable");}
      el("barge").textContent=mic?"Mic on":"Mic off";
    };
    el("pair").onclick=()=>{drop();group.start(2);ctx.cam.setPreset("groupShowcase");};
    function command(text){
      const match=text.match(/^group dance(?: ([234]))?$/i);
      if(match||/^pair$/i.test(text)){
        drop();ctx.cam.setPreset("groupShowcase");group.start(match?Number(match[1]||4):2);
      }else if(/^say .+/i.test(text)){
        if(root.deskLocalSpeech)DeskVoice.play(current(),{text:text.slice(4)},feedback);
        else feedback("Start the loopback server for speech");
      }else if(/^play voice(?: \d+)?$/i.test(text))voice(text.split(" ")[2]?Number(text.split(" ")[2])-1:null);
      else if(/^spawn (orb|cube)$/i.test(text))spawn(text.split(" ")[1].toLowerCase(),current());
      else return false;
      return true;
    }
    function packet(msg){
      if(!msg||!director.active)return;
      if(msg.type==="connected"){last.clear();poses.clear();return;}
      if(msg.type==="memory"&&typeof msg.note==="string"){
        feedback(msg.note.slice(0,120));
        return;
      }
      const a=agents.find(x=>x.id===msg.operator);
      if(!a)return;
      if(msg.type==="affect"&&Array.isArray(msg.pad)&&msg.pad.length===3&&msg.pad.every(x=>Number.isFinite(x)&&Math.abs(x)<=1)){
        a.stagePAD=msg.pad;return;
      }
      if(msg.type==="prop")return spawn(msg.kind,a);
      if(accept(msg,last.get(a.id)??-1,Date.now())){
        poses.set(a,msg);last.set(a.id,msg.seq);
      }
    }
    function step(dt){
      group.step(dt);
      if(prop){
        const {actor:a,mesh,socket}=prop;
        prop.time+=dt;
        if(a.relay||a.visualReach||a.loading||a.pendingLook||prop.time>8){drop();return;}
        const target=DeskPose.nearby(a,.18,1.34,.38);
        mesh.position.copyFrom(target);
        mesh.position.y+=.25*Math.exp(-6*prop.time)*Math.cos(10*prop.time);
        socket.computeWorldMatrix(true);
        a.stageContact ||= {pitch:0,yawHead:0};
        const p=socket.getAbsolutePosition();
        const actual=DeskPose.perform(a,p,Math.min(1,prop.time*3),p,dt,solve);
        feedback(B.Vector3.Distance(actual,p)<.035?"Grip aligned":"Reaching");
      }
      for(const a of agents){
        if(a.relay||a.visualReach||a.stageContact||a.loading||a.stageCue)continue;
        if(a.stagePAD)for(const [i,k] of ["p","a","d"].entries())a.response[k]+=(a.stagePAD[i]-a.response[k])*(1-Math.exp(-dt*5));
        const msg=poses.get(a);
        if(!msg||Date.now()-msg.time>50){a.clipKey=null;continue;}
        a.clipKey="stream";
        for(const [name,x,y,z,w] of msg.pose){
          const q=a.operator?.joint[name]?.rotationQuaternion;
          if(q)q.set(x,y,z,w).normalize();
        }
      }
    }
    function stop(){
      drop();group.stop();poses.clear();last.clear();
      for(const a of agents){a.stagePAD=null;a.clipKey=null;}
      DeskVoice.stop();mic=false;el("barge").textContent="Mic off";DeskVoice.monitor(false);
    }
    return {command,packet,step,stop};
  }
  root.DeskStudio={create,accept};
})(globalThis);
