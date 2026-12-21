// Catalogs are supplied by the host. Local files are held in this tab only.
(function(root){
  "use strict";
  function extended(g) {
    const skin=g?.skins?.[0];
    if(!['LivingDesk.extended.1','LivingDesk.private.2'].includes(skin?.name))return false;
    if(g.skins.length!==1||g.nodes?.length>640||g.nodes?.length!==skin.joints?.length+1||
       g.meshes?.length!==1||g.cameras?.length||g.extensions?.KHR_lights_punctual||
       new Set(g.nodes.map(n=>n.name)).size!==g.nodes.length||
       !skin.joints.every(i=>Number.isInteger(i)&&i>=0&&i<g.nodes.length&&g.nodes[i].mesh===undefined)||
       new Set(skin.joints).size!==skin.joints.length)return false;
    // Validate the unchanged driver chain through the original v1 validator.
    const mesh=g.nodes.find(n=>n.mesh===0&&n.skin===0);
    if(!mesh||!skin.joints.slice(0,15).every((v,i)=>v===i))return false;
    const nodes=g.nodes.slice(0,15).map(n=>({...n,children:n.children?.filter(i=>i<15)}));
    nodes.push(mesh);
    return OperatorRig.matchesProfile({...g,nodes,scene:0,scenes:[{nodes:[0,15]}],
      skins:[{...skin,name:'LivingDesk.v1',joints:skin.joints.slice(0,15)}]});
  }
  let serial=0;
  async function validate(file) {
    if(file.size>64*1024*1024)throw Error("Model exceeds 64 MiB");
    const bytes=await file.arrayBuffer();
    let check;
    if(location.protocol!=='file:'&&typeof Worker==="function"){
      try{
        check=await new Promise((resolve,reject)=>{
          const worker=new Worker('./living/model-worker.js');
          const timer=setTimeout(()=>{worker.terminate();reject(Error("Validation timed out"));},12000);
          worker.onerror=()=>{clearTimeout(timer);worker.terminate();reject(Error("Worker unavailable"));};
          worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();resolve(data);};
          worker.postMessage(bytes);
        });
      }catch{ /* Offline previews use the same validator locally. */ }
    }
    check ||= RigLabCore.validateGlbBuffer(bytes);
    if(!check.ok)throw Error(check.error);
    const g=check.json;
    if(g.cameras?.length||g.extensions?.KHR_lights_punctual)throw Error("Remove cameras and lights before loading.");
    return {file:new File([bytes],"desk-model-"+(++serial)+".glb",{type:"model/gltf-binary"}),compatible:OperatorRig.matchesProfile(g)||extended(g)};
  }
  function attach(agents,equip,following,log){
    const ui=id=>document.getElementById(id),picker=ui("wardrobe"),select=ui("targetAgent"),grid=ui('looks');
    const catalog=[['standard','Desk rig','Default'],...(root.deskLooks||[])];
    const cache=new Map(),say=s=>ui('lookStatus').textContent=s;
    const current=()=>agents.find(a=>a.id===select.value);
    for(const a of agents)select.add(new Option(a.name+" · "+a.role,a.id));
    const style=ui("walkStyle");
    const choose=ui("chooseMotion"),input=ui("motionFile"),source=ui("motionSource");
    function install(data){
      if(!root.DeskStride.install(data))return false;
      style.add(new Option("Game walk","game"));
      source.textContent=data.transitions?"Game motion · walk, run, stop and both turns":"Game motion · walk and run";
      choose.hidden=true;
      return true;
    }
    if(install(root.deskLocomotion))for(const a of agents)a.walkStyle="game";
    choose.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files[0],a=current();
      if(!file||choose.hidden||choose.disabled)return;
      choose.disabled=true;
      try{
        if(file.size>65536||!install(JSON.parse(await file.text())))throw Error();
        a.walkStyle="game";
        say(a.name+" · Game walk selected. Use an imported rig to see the motion.");
        render();
      }catch{
        source.textContent="Choose a valid cycles.json up to 64 KiB.";
      }finally{
        choose.disabled=false;
        input.value="";
      }
    };
    style.onchange=()=>{current().walkStyle=style.value;};
    function render(){
      const a=current();
      style.value=a.walkStyle;
      for(const button of grid.children)button.setAttribute('aria-pressed',String(button.dataset.key===(a.pendingLook||a.look)));
    }
    function add(row){
      const [id,name,skin,url,portrait]=row;
      const el=document.createElement('button');el.dataset.key=id;
      if(portrait){
        const img=new Image();img.loading="lazy";img.alt="";img.src=portrait;el.append(img);
      }
      const b=document.createElement("b"),small=document.createElement('small');
      b.textContent=name;small.textContent=skin;el.append(b,small);grid.append(el);
      el.onclick=()=>{
        const a=current();a.pendingLook=id;
        say(a.name+" · "+name+(a.relay||a.state==='reach'?" queued after contact":" selected"));render();
      };
    }
    catalog.forEach(add);
    ui('openRoster').onclick=()=>{
      select.value=following()?.id||select.value;
      say('Choose a look. Operator roles and tasks stay the same.');render();picker.showModal();
    };
    select.onchange=render;
    ui('closeRoster').onclick=()=>picker.close();
    async function swap(a,id){
      const epoch=a.lookEpoch||0;
      a.loading=true;
      const row=catalog.find(x=>x[0]===id);
      try{
        let file=null;
        if(id!=='standard'){
          if(!row)throw Error("Missing look");
          file=cache.get(id);
          if(!file){
            const url=new URL(row[3],location.href);
            if(url.origin!==location.origin&&url.origin!==root.deskAssetOrigin)throw Error("Only same-origin looks allowed");
            const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(30000)});
            if(!response.ok)throw Error("Model unavailable");
            const checked=await validate(await response.blob());
            if(!checked.compatible)throw Error("Incompatible rig");
            file=checked.file;
            if(cache.size>=4)cache.delete(cache.keys().next().value);
            cache.set(id,file);
          }
        }
        if(epoch!==(a.lookEpoch||0)||a.pendingLook&&a.operator)return;
        if(await equip(a,file)){
          a.look=id;
          const offset=row?.[5]?.heelPitchOffset;
          if(Number.isFinite(offset)&&Math.abs(offset)<=.35)
            for(const sole of a.operator.soles||[])sole.heelPitchOffset=offset;
          a.operator.idle=root.DeskIdle.bind(root.deskIdles?.[id],a.operator.joint);
          if(a.id===select.value)say(a.name+" · "+row[1]+" equipped");
        }
      }catch(error){
        log(a.name,error.message);say(error.message);
        if(!a.operator){await equip(a);a.look='standard';}
      }finally{a.loading=false;render();}
    }
    for(const a of agents)swap(a,root.deskDefaults?.[a.id]||"standard");
    return {catalog,swap};
  }
  root.DeskWardrobe={attach,validate,extended};
})(globalThis);
