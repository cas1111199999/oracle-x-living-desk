// Fractional action units, calibrated in metres on the normalized desk skeleton.
(function(root){
  "use strict";
  const unit=x=>Math.min(1,Math.max(0,x||0));
  function actions(s={},v={},blink=0){
    const happy=unit(s.p),stress=unit(-s.p),alert=unit(s.a),focus=unit(s.d);
    const smile=unit(happy*1.45+.22*(v.spread||0)),cheek=unit(.72*smile+.24*alert*focus);
    const knit=unit(stress*alert*1.85),raise=unit(.6*alert+.26*happy-.35*knit);
    const close=unit(blink),tight=unit(cheek*.52+knit*.3)*(1-close);
    return {smile,cheek,raise,knit,close,tight,
      open:unit(v.open??s.mouth),round:unit(v.round),spread:unit(v.spread),
      wrinkle:unit(raise*.7+knit*.8+cheek*tight),flush:unit(alert*(.3+.7*happy))};
  }
  // Preserve radial depth relative to the open pose. Invalid geometry is skipped.
  function slide(y,base,r=.012){
    if(r<.007||r>.02||!Number.isFinite(y+base+r))return 0;
    const z=h=>Math.sqrt(Math.max(0,r*r-Math.min((.92*r)**2,h*h)));
    return Math.max(-.003,Math.min(.003,z(y)-z(base)));
  }
  function bind(agent,j,asset){
    const rest=new Map(),morphs=new Map(),skin=[],lids=[];
    for(const node of Object.values(j))if(node?.position)rest.set(node,node.position.clone());
    for(const m of asset?.meshes||[]){
      const mm=m.morphTargetManager;
      if(mm)for(let i=0;i<mm.numTargets;i++){
        const t=mm.getTarget(i),name=t.name.toLowerCase();
        if(!morphs.has(name))morphs.set(name,new Set());
        morphs.get(name).add(t);
      }
      const mat=m.material;
      if(!mat?.albedoColor)continue;
      if(/Eyes_03/i.test(mat.name)&&mat.alpha<.5){
        mat.backFaceCulling=false;mat.disableDepthWrite=true;
        mat.metallic=0;mat.roughness=.095;mat.indexOfRefraction=1.376;
        mat.specularIntensity=.48;mat.useRadianceOverAlpha=false;
      }
      if(/head|face|skin/i.test(mat.name)&&m.isVerticesDataPresent("uv")){
        const encoded=mat.metadata?.gltf?.extras?.deskWrinkle;
        if(mat.detailMap&&!mat.detailMap.texture&&typeof encoded==="string"&&encoded.length<1600000&&
           /^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(encoded)){
          const tex=BABYLON.Texture.CreateFromBase64String("data:image/png;base64,"+encoded,
            "wrinkle-"+mat.uniqueId,mat.getScene(),false,false);
          tex.gammaSpace=false;
          asset.textures.push(tex);
          Object.assign(mat.detailMap,{texture:tex,diffuseBlendLevel:0,roughnessBlendLevel:0,bumpLevel:0,isEnabled:true});
        }
        skin.push({mat,base:mat.albedoColor.clone(),detail:mat.detailMap?.texture?mat.detailMap:null});
      }
    }
    for(const side of ["l","r"]){
      const eye=j["src_"+side+"_eye_ball"];
      for(const part of ["blink","lower"]){
        const lid=j["src_"+side+"_eye_"+part];
        if(!lid||!eye)continue;
        lid.computeWorldMatrix(true);eye.computeWorldMatrix(true);
        const center=BABYLON.Vector3.TransformCoordinates(eye.getAbsolutePosition(),BABYLON.Matrix.Invert(lid.parent.computeWorldMatrix(true)));
        lids.push({lid,center,base:rest.get(lid),sign:part==="blink"?-1:1});
      }
    }
    const move=(key,x,y,z)=>{
      const n=j["src_"+key],p=rest.get(n);
      if(p)n.position.set(p.x+x,p.y+y,p.z+z);
    };
    const set=(key,v)=>{
      for(const t of morphs.get(key)||[])t.influence=unit(v);
    };
    let flush=0;
    return (dt,reduced,response,gaze)=>{
      const a=actions(reduced?{}:response||{},reduced||agent.relay||agent.visualReach?{}:agent.viseme||{},gaze.close);
      const jaw=morphs.has("jawopen");
      set("jawopen",a.open);set("mouthfunnel",a.round);set("mouthpucker",a.round*.55);
      set("browinnerup",a.raise);
      if(j.src_jaw)BABYLON.Quaternion.RotationYawPitchRollToRef(0,jaw?0:.19*a.open,0,j.src_jaw.rotationQuaternion);
      const head=j.Head.rotationQuaternion?.toEulerAngles();
      for(const [side,sign,key] of [["l",1,"left"],["r",-1,"right"]]){
        for(const [prefix,value] of [["mouthsmile",a.smile],["mouthstretch",a.spread],["cheeksquint",a.cheek],
          ["eyeblink",a.close],["eyesquint",a.tight],["browdown",a.knit],["browouterup",a.raise*.68]])
          set(prefix+key,value);
        const corner=morphs.has("mouthsmile"+key)?0:a.smile;
        move(side+"_lip_corner",sign*.003*(a.spread+corner-a.round),.003*corner,.003*a.round);
        move(side+"_upper_cheek",0,.0026*a.cheek,.0012*a.cheek);
        move(side+"_cheek",0,.0014*a.cheek,.001*a.smile);
        move(side+"_brow_02",-sign*.0013*a.knit,.0025*(a.raise-a.knit),.0005*a.knit);
        move(side+"_brow_03",0,.0017*a.raise-.001*a.tight,0);
        const tension=reduced?0:unit(sign*(head?.y||0)+.6*Math.abs(head?.x||0));
        move("scm_"+side,0,.002*tension,.002*tension);
        move("platysma_"+side,0,-.002*unit(tension+a.open),.001*tension);
      }
      move("lower_lip",0,jaw?0:-.0018*a.open,.002*a.round);
      move("upper_lip",0,.001*a.open,.002*a.round);
      for(const {lid,center,base,sign} of lids){
        lid.position.y+=sign*.0015*a.tight;
        lid.position.z=base.z+slide(lid.position.y-center.y,base.y-center.y);
      }
      flush=reduced?0:flush+(a.flush-flush)*(1-Math.exp(-3*dt));
      for(const {mat,base,detail} of skin){
        mat.albedoColor.set(base.r*(1+.026*flush),base.g*(1-.022*flush),base.b*(1-.026*flush));
        if(detail)detail.bumpLevel=reduced?0:.65*a.wrinkle;
      }
    };
  }
  root.DeskPhysiology={actions,slide,bind};
})(globalThis);
