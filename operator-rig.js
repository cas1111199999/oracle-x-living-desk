// Original hard-surface operator. The viewer and live solver use the same bind pose.
(function (root) {
  "use strict";
  const Core = typeof module === "object" ? require("./rig-lab/rig-lab-core.js") : root.RigLabCore;

  function build(color = "#38bdf8") {
    const tint = [1,3,5].map(i => (parseInt(color.slice(i,i+2),16)/255) ** 2.2);
    const finishes = [
      ["Graphite", [.043,.063,.105], .34],
      ["Ceramic", [.61,.74,.88], .17],
      ["Lens", [.006,.012,.03], .55],
      ["Beacon", tint, .05, tint]
    ];
    const materials = finishes.map(([name,rgb,metallicFactor,emissiveFactor]) => ({
      name, emissiveFactor,
      pbrMetallicRoughness:{ baseColorFactor:[...rgb,1], metallicFactor, roughnessFactor:.41 }
    }));
    const nodes = [], origins = [], bind = [], ids = {};
    const pos = [], normal = [], joints = [], weights = [], faces = materials.map(() => []);
    function bone(name, parent, x, y, z=0) {
      const id = nodes.length, translation = [x,y,z];
      ids[name] = id;
      nodes.push({name,translation});
      if (parent != null) (nodes[parent].children ||= []).push(id);
      const p = origins[parent] || [0,0,0];
      origins.push([x+p[0], y+p[1], z+p[2]]);
      bind.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -x-p[0],-y-p[1],-z-p[2],1);
      return id;
    }
    // Cross sections run bottom to top. Split normals at each armor bevel.
    function shell(id, mat, rows, dx=0, dz=0, n=10) {
      const [x,y,z] = origins[id];
      function face(a,b,c,d) {
        const [u,v,w] = b.map((f,k)=>f-a[k]), [i,j,k] = c.map((f,k)=>f-a[k]);
        const cross = [v*k-w*j,w*i-u*k,u*j-v*i], len = Math.hypot(...cross);
        const start = pos.length/3;
        for (const p of d ? [a,b,c,d] : [a,b,c]) {
          pos.push(...p);
          normal.push(...cross.map(t=>t/len));
          joints.push(id,0,0,0);
          weights.push(1,0,0,0);
        }
        faces[mat].push(start,start+1,start+2);
        if (d) faces[mat].push(start,start+2,start+3);
      }
      const rings = rows.map(([h,rx,rz,offset=0]) => Array.from({length:n},(_,i)=>{
        const a = (i+.5)*2*Math.PI/n;
        return [x+dx+rx*Math.cos(a),y+h,z+dz+offset+rz*Math.sin(a)];
      }));
      const end = rings.at(-1);
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        for(let r=1;r<rings.length;r++) {
          const lo=rings[r-1], hi=rings[r];
          face(lo[i],hi[i],hi[j],lo[j]);
        }
        if(i>0 && j!==0) {
          face(rings[0][0],rings[0][i],rings[0][j]);
          face(end[0],end[j],end[i]);
        }
      }
    }
    const hips = bone("Hips",null,0,.95);
    const spine = bone("Spine",hips,0,.32);
    const head = bone("Head",spine,0,.38);
    const visor = bone("Visor",head,0,.013,.115);
    shell(hips,0,[[-.08,.136,.082],[-.018,.184,.119],[.08,.15,.096],[.27,.132,.093]]);
    shell(hips,2,[[.048,.174,.117],[.101,.162,.105]]);
    shell(hips,3,[[.054,.047,.013],[.089,.055,.015]],0,.109,6);
    for(let i=0;i<3;i++) {
      const h=-.21+.048*i;
      shell(spine,0,[[h,.134,.106],[h+.037,.15,.117]]);
    }
    shell(spine,1,[[-.09,.137,.108],[-.022,.184,.134],[.122,.222,.148],[.202,.188,.107],[.232,.091,.078]]);
    shell(spine,0,[[-.017,.06,.02],[.101,.146,.033],[.143,.154,.024]],0,.121,8);
    shell(spine,3,[[.003,.008,.007],[.091,.094,.017],[.101,.088,.015]],0,.153,8);
    shell(spine,2,[[.166,.077,.079],[.323,.062,.065]]);
    shell(spine,0,[[-.077,.085,.046],[.145,.103,.049],[.184,.082,.03]],0,-.135,8);
    shell(spine,3,[[-.029,.021,.011],[.121,.021,.011]],0,-.182,8);
    shell(head,1,[[-.136,.065,.078,.035],[-.066,.121,.128], [.077,.137,.13],[.137,.096,.092],[.157,.045,.05]]);
    shell(head,2,[[-.072,.088,.076,.039],[-.012,.14,.124],[.065,.138,.118]],0,.019,12);
    shell(visor,3,[[-.013,.085,.021],[.019,.116,.034]],0,.017,12);
    for(const side of [-1,1]) {
      const s=side<0?"Left":"Right";
      const arm=bone(s+"UpperArm",spine,side*.24,.18);
      const elbow=bone(s+"Forearm",arm,0,-.30);
      const hand=bone(s+"Hand",elbow,0,-.28);
      const thigh=bone(s+"Thigh",hips,side*.108,0);
      const knee=bone(s+"Shin",thigh,0,-.434);
      const foot=bone(s+"Foot",knee,0,-.434);
      shell(head,0,[[-.062,.022,.048],[.044,.024,.051]],side*.129,-.011,8);
      shell(head,3,[[-.028,.01,.029],[.011,.011,.032]],side*.149,-.011,8);
      shell(arm,0,[[-.3,.049,.051],[-.106,.073,.075],[.05,.061,.06]]);
      shell(arm,1,[[-.105,.081,.091],[-.003,.094,.092],[.053,.065,.073]],side*.014);
      shell(arm,3,[[-.139,.073,.079],[-.111,.08,.087]],side*.01);
      shell(elbow,2,[[-.275,.039,.04],[-.028,.061,.059],[.044,.047,.046]]);
      shell(elbow,1,[[-.21,.054,.052],[-.091,.073,.073],[-.042,.059,.062]]);
      shell(elbow,3,[[-.239,.052,.05],[-.216,.053,.051]]);
      shell(hand,0,[[-.048,.041,.048],[.031,.051,.053]]);
      shell(hand,2,[[-.069,.028,.017],[.007,.023,.016]],-side*.039,.034,6);
      for(let i=0;i<4;i++) shell(hand,2,[[-.094+.005*Math.abs(i-1),.015,.01],[-.039,.02,.011]],0,i*.022-.033,6);
      shell(thigh,0,[[-.447,.061,.059],[-.17,.093,.098],[.032,.079,.079]]);
      shell(thigh,1,[[-.337,.076,.081],[-.149,.099,.111],[-.091,.091,.098]],side*.008);
      shell(thigh,3,[[-.366,.072,.076],[-.348,.075,.078]]);
      shell(knee,0,[[-.44,.054,.057],[-.099,.071,.073],[.049,.069,.067]]);
      shell(knee,1,[[-.348,.063,.064],[-.164,.085,.092],[-.071,.074,.079]]);
      shell(knee,2,[[-.069,.049,.032],[.013,.064,.041],[.043,.043,.03]],0,.059);
      shell(foot,2,[[-.082,.082,.154,.054],[-.048,.084,.155,.054],[-.006,.074,.141,.044],[.053,.064,.078]]);
      shell(foot,3,[[-.048,.085,.155,.054],[-.034,.083,.153,.054]]);
    }
    const views=[], accessors=[], pieces=[];
    let length=0;
    function add(values,type,size,short=false,range=false) {
      const data=short?new Uint16Array(values):new Float32Array(values);
      const a={bufferView:views.length,componentType:short?5123:5126,type,count:values.length/size};
      if(range) {
        a.min=Array(size).fill(Infinity);
        a.max=Array(size).fill(-Infinity);
        data.forEach((v,i)=>{ a.min[i%size]=Math.min(v,a.min[i%size]); a.max[i%size]=Math.max(v,a.max[i%size]); });
      }
      views.push({buffer:0,byteOffset:length,byteLength:data.byteLength});
      pieces.push(new Uint8Array(data.buffer));
      length=(length+data.byteLength+3)&~3;
      return accessors.push(a)-1;
    }
    const attributes={POSITION:add(pos,"VEC3",3,false,true), NORMAL:add(normal,"VEC3",3),
      JOINTS_0:add(joints,"VEC4",4,true), WEIGHTS_0:add(weights,"VEC4",4)};
    const primitives=faces.map((indices,material)=>({attributes,material,indices:add(indices,"SCALAR",1,true)}));
    const skin={joints:nodes.map((_,i)=>i),skeleton:hips,inverseBindMatrices:add(bind,"MAT4",16)};
    const mesh=nodes.push({name:"Operator",mesh:0,skin:0})-1;
    // Standalone clips for inspection. The desk replaces these with live task poses.
    function clip(name,walk) {
      const times=Array.from({length:33},(_,i)=>i*(walk?1:4)/32);
      const input=add(times,"SCALAR",1,false,true);
      const channels=[],samplers=[];
      function key(node,path,sample) {
        const data=times.flatMap((_,i)=>sample(i*Math.PI/16));
        const size=path==="rotation"?4:3;
        channels.push({target:{node,path},sampler:samplers.length});
        samplers.push({input,output:add(data,"VEC"+size,size)});
      }
      function rotate(node,fn) {
        key(node,"rotation",t=>[Math.sin(fn(t)/2),0,0,Math.cos(fn(t)/2)]);
      }
      const height=t=>.921-.014*Math.cos(2*t);
      if (walk) key(hips,"translation",t=>[0,height(t),0]);
      else key(spine,"translation",t=>[0,.32+.005*Math.sin(t),0]);
      rotate(head,t=>.028*Math.sin(t));
      for (const side of [-1,1]) {
        const s=side<0?"Left":"Right";
        const swing=t=>side*Math.cos(t);
        // Solve the preview clip in the sagittal plane. Each sole rests at
        // ground level through stance and sweeps forward during swing.
        const reach=t=>.23*swing(t);
        const drop=t=>height(t)-.082-.085*Math.max(0,-side*Math.sin(t))**2;
        const bend=t=>2*Math.acos(Math.hypot(reach(t),drop(t))/.868);
        const tilt=t=>Math.atan2(reach(t),drop(t));
        rotate(ids[s+"UpperArm"],t=>walk ? .32*swing(t) : .03*Math.sin(t));
        rotate(ids[s+"Forearm"],()=>-.21);
        if (walk) {
          rotate(ids[s+"Thigh"],t=>-tilt(t)-bend(t)/2);
          rotate(ids[s+"Shin"],bend);
          rotate(ids[s+"Foot"],t=>tilt(t)-bend(t)/2);
        }
      }
      return {name,samplers,channels};
    }
    const animations=[clip("Idle",false),clip("Walk",true)];
    const bin=new Uint8Array(length);
    pieces.forEach((piece,i)=>bin.set(piece,views[i].byteOffset));
    return Core.packGlb({asset:{version:"2.0",generator:"Living Desk"},scene:0,scenes:[{nodes:[hips,mesh]}],
      nodes,skins:[skin],meshes:[{primitives}],materials,animations,accessors,bufferViews:views,buffers:[{byteLength:length}]},bin);
  }
  // Bind coordinates in meters. Names alone do not establish compatibility.
  function matchesProfile(gltf) {
    if (gltf?.skins?.[0]?.name !== "LivingDesk.v1") return false;
    const nodes = gltf.nodes;
    const skin = gltf.skins[0];
    const expect = {
      Hips: [null,0,1.019,0],
      Spine: ["Hips",0,.32,0],
      Head: ["Spine",0,.2162,-.0219]
    };
    for (const sign of [-1,1]) {
      const s = sign < 0 ? "Left" : "Right";
      expect[s+"UpperArm"] = ["Spine",.165*sign,.063,-.046];
      expect[s+"Forearm"] = [s+"UpperArm",0,-.243,0];
      expect[s+"Hand"] = [s+"Forearm",0,-.328,0];
      expect[s+"Thigh"] = ["Hips",.108*sign,0,0];
      expect[s+"Shin"] = [s+"Thigh",0,-.434,0];
      expect[s+"Foot"] = [s+"Shin",0,-.434,0];
    }
    const matches = (values,goal) => Array.isArray(values) && values.length === goal.length &&
      goal.every((v,i)=>Number.isFinite(values[i]) && Math.abs(v-values[i])<.0005);
    if (!Array.isArray(nodes) || nodes.length !== 16 || !Array.isArray(skin.joints) ||
        skin.joints.length !== 15 || gltf.skins.length !== 1 || gltf.meshes?.length !== 1 ||
        gltf.cameras?.length || gltf.extensions?.KHR_lights_punctual ||
        nodes.some(n=>!n || (n.children && !Array.isArray(n.children)))) return false;
    const mesh = nodes.findIndex(n=>n.skin === 0 && n.mesh === 0);
    const roots = gltf.scenes?.[gltf.scene ?? 0]?.nodes;
    if (mesh < 0 || !Array.isArray(roots) || roots.length !== 2 ||
        !roots.includes(skin.skeleton) || !roots.includes(mesh) || skin.joints.includes(mesh) ||
        nodes[mesh].matrix || nodes[mesh].translation || nodes[mesh].scale || nodes[mesh].rotation ||
        !skin.joints.every(i=>Number.isInteger(i) && i >= 0 && i < nodes.length)) return false;
    const ids = new Map(skin.joints.map(i=>[nodes[i]?.name,i]));
    return Object.entries(expect).every(([name,[parent,...pos]]) => {
      const i = ids.get(name), node = nodes[i];
      if (!node || node.matrix || !matches(node.translation,pos) ||
          !matches(node.rotation || [0,0,0,1],[0,0,0,1]) ||
          !matches(node.scale || [1,1,1],[1,1,1])) return false;
      const parents = nodes.filter(n=>n.children?.includes(i));
      return parent ? parents.length===1 && parents[0]===nodes[ids.get(parent)]
                    : !parents.length && skin.skeleton===i;
    });
  }
  if(typeof module==="object") module.exports={build,matchesProfile};
  else root.OperatorRig={build,matchesProfile};
})(globalThis);
