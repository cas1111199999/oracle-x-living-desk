(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const pass = $("pass"), cancel = $("cancel"), pause = $("pause"), miss = $("miss");
  const motion = window.HandoffMotion, B = window.BABYLON;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  async function loadOperator(scene, color, sender) {
    const file = new File([OperatorRig.build(color)], "operator.glb", {type:"model/gltf-binary"});
    const asset = await B.SceneLoader.LoadAssetContainerAsync("",file,scene,null,".glb");
    for (const clip of [...asset.animationGroups]) {
      clip.stop();
      clip.dispose();
    }
    const joints = Object.fromEntries(asset.skeletons[0].bones.map(b=>[b.name,b.getTransformNode()]));
    asset.addAllToScene();
    return motion.operator(joints,sender);
  }

  function stage(scene) {
    const V = B.Vector3, create = B.MeshBuilder;
    const mat = (hex,lit=false) => {
      const m = new B.StandardMaterial(hex,scene);
      m.diffuseColor = B.Color3.FromHexString(hex);
      m.specularColor.setAll(0);
      if (lit) {
        m.emissiveColor = m.diffuseColor.clone();
        m.disableLighting = true;
      }
      return m;
    };
    const place = (mesh,position,material) => {
      mesh.position.copyFromFloats(...position);
      mesh.material = material;
      return mesh;
    };
    const base = mat("#080f1c"), trim = mat("#254467"), mint = mat("#21efba",true);
    const ring = (pos,diameter,material,thickness=.011) =>
      place(create.CreateTorus("ring",{diameter,thickness,tessellation:64},scene),pos,material);
    const hemi = new B.HemisphericLight("sky",new V(0,1,0),scene);
    hemi.intensity = .82;
    hemi.groundColor.set(.32,.41,.59);
    const key = new B.DirectionalLight("key",new V(.4,-.7,-1),scene);
    key.intensity = 1.33;
    const rim = new B.DirectionalLight("rim",new V(-.4,-.3,1),scene);
    rim.diffuse.set(.34,.64,1);
    rim.intensity = 1.7;
    place(create.CreateGround("floor",{width:40,height:40},scene),[0,-.04,0],base);
    const grid = [];
    for (let i=-12;i<=12;i++) {
      grid.push([new V(-6,-.035,i/2),new V(6,-.035,i/2)],
                [new V(i/2,-.035,-6),new V(i/2,-.035,6)]);
    }
    create.CreateLineSystem("grid",{lines:grid},scene).color = new B.Color3(.075,.13,.21);
    scene.fogMode = B.Scene.FOGMODE_LINEAR;
    scene.fogColor = new B.Color3(.038,.069,.125);
    scene.fogStart = 7;
    scene.fogEnd = 13;
    for (const x of [-1.45,1.45]) {
      const color = mat(x<0 ? "#f43f5e" : "#38bdf8",true);
      place(create.CreateCylinder("pad",{diameter:1.22,height:.04,tessellation:64},scene),[x,-.02,0],base);
      ring([x,.001,0],1.15,color);
      ring([x,.001,0],.99,trim);
      const shadow = place(create.CreateDisc("shadow",{radius:.32},scene),[x,.002,0],mat("#060b14"));
      shadow.rotation.x = -Math.PI/2;
      shadow.scaling.x = .54;
      shadow.rotation.y = x<0 ? 1.15 : -1.15;
    }
    const [x,y,z] = motion.anchors.dock;
    const dock = mat("#2379aa",true);
    ring([x,.015,z],.35,trim);
    ring([x,y-.2,z],.23,trim);
    ring([x,y-.16,z],.3,dock,.022);
    const {release, catch:target} = motion.anchors;
    const height = Math.min(1.1,V.Distance(V.FromArray(release),V.FromArray(target))*.28);
    const path = Array.from({length:17},(_,i)=>
      V.FromArray(OracleHandoffs.arc(release,target,i/16,height)));
    const guide = create.CreateDashedLines("trajectory",{points:path,dashNb:42,dashSize:1,gapSize:2},scene);
    guide.color = B.Color3.FromHexString("#3a627a");
    const tile = create.CreateBox("signal",{size:.12},scene);
    tile.material = mat("#053933");
    tile.material.emissiveColor.set(.01,.38,.26);
    const core = create.CreateBox("core",{size:.09},scene);
    core.material = mint;
    core.parent = tile;
    tile.material.alpha = .54;
    const frame = create.CreateBox("cage",{size:.158},scene);
    frame.parent = tile;
    frame.material = mat("#64f0d0",true);
    frame.material.alpha = .08;
    frame.enableEdgesRendering();
    frame.edgesWidth = 2.2;
    frame.edgesColor.set(.4,1,.91,1);
    const glow = new B.PointLight("signalLight",V.Zero(),scene);
    glow.diffuse.set(.18,1,.78);
    glow.intensity = .1;
    glow.range = .62;
    return (position,spin,docked,aiming) => {
      guide.isVisible = aiming;
      tile.position.set(...position);
      tile.rotation.set(.3,spin+.55,.18);
      glow.position.copyFrom(tile.position);
      dock.emissiveColor.copyFrom(docked ? mint.emissiveColor : dock.diffuseColor);
    };
  }

  async function init() {
    if (!B?.Engine.isSupported() || !motion) throw new Error("WebGL or Babylon unavailable");
    const canvas = $("view");
    const engine = new B.Engine(canvas,true,{stencil:false});
    engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio,1.5));
    const scene = new B.Scene(engine);
    scene.useRightHandedSystem = true;
    scene.clearColor.set(.038,.069,.125,1);
    const cam = new B.ArcRotateCamera("view",Math.PI/2,1.36,5,new B.Vector3(0,1.02,0),scene);
    cam.attachControl(canvas,true);
    cam.panningSensibility = 0;
    cam.lowerBetaLimit = .4;
    cam.upperBetaLimit = 1.54;
    cam.lowerRadiusLimit = 2.7;
    cam.wheelPrecision = 55;
    function fit() {
      engine.resize();
      cam.radius = Math.max(3.85,5.45*canvas.clientHeight/canvas.clientWidth);
      cam.upperRadiusLimit = cam.radius*1.6;
    }
    $("reset").onclick = () => {
      cam.alpha = Math.PI/2;
      cam.beta = 1.36;
      fit();
    };
    window.addEventListener("resize",fit);
    fit();
    const show = stage(scene);
    const ruby = await loadOperator(scene,"#f43f5e",true);
    const diamond = await loadOperator(scene,"#38bdf8",false);
    const h = OracleHandoffs.create();
    const phases = ["anticipate","flight","absorb","inspect","dock"];
    const labels = Array.from($("steps").children);
    let serial = 0, frame = null, end = null, elapsed = 0, paused = false;
    let pose = motion.pose(null), finalPose, last = 0, gap = null;
    function draw() {
      const left = ruby.apply(pose);
      const right = diamond.apply(pose);
      const flying = frame?.phase === "flight";
      const docked = end?.status === "docked";
      const position = docked ? end.position : flying ? frame.position :
        frame?.owner === "Diamond" ? right : left;
      show(position,flying ? frame.progress*Math.PI*2 : 0,docked,!end && (!frame || flying || frame.phase==="anticipate"));
    }
    function display() {
      const docked = end?.status === "docked";
      const step = docked ? phases.length : phases.indexOf(frame?.phase);
      labels.forEach((el,i)=>el.className = i===step ? "current" : i<step ? "done" : "");
      const status = frame ? frame.id+" · "+(paused ? "Paused" : labels[step].textContent) :
        docked ? end.id+" · Docked" : end ? "Returned · "+end.reason : "Ready";
      if ($("status").textContent !== status) $("status").textContent = status;
      $("owner").textContent = frame?.owner ?? end?.owner ?? "Ruby";
      $("error").textContent = gap == null ? "—" : (gap*100).toFixed(1)+" cm";
      pass.disabled = miss.disabled = !!frame;
      cancel.disabled = pause.disabled = !frame;
      pause.textContent = paused ? "Resume" : "Pause";
    }
    function finish(event) {
      finalPose = pose;
      end = event;
      frame = null;
      paused = false;
      elapsed = reduced.matches ? .4 : 0;
      pose = motion.settle(finalPose,end.status==="docked",elapsed/.4);
      draw();
      display();
    }
    pass.onclick = () => {
      if (!h.start({id:"SIM-"+(++serial),mode:"simulation",from:"Ruby",to:"Diamond",...motion.anchors})) return;
      end = gap = null;
      frame = h.snapshot();
      pose = motion.pose(frame,miss.checked);
      last = performance.now();
      draw();
      display();
    };
    pause.onclick = () => {
      paused = !paused;
      last = performance.now();
      display();
    };
    cancel.onclick = () => { if (frame) finish(h.cancel()); };
    document.addEventListener("visibilitychange",()=>{
      if (document.hidden && frame) finish(h.cancel("hidden"));
    });
    function advance(dt) {
      // Read the last solved GLB joint. The receive pose is held through
      // the contact window, including frames that cross the phase boundary.
      const palm = diamond.palm();
      const result = h.update(dt,{receiverPalm:palm});
      if (frame.phase === "flight" &&
          (result.frame?.phase === "absorb" || result.event?.reason === "missed-catch")) {
        gap = B.Vector3.Distance(B.Vector3.FromArray(palm),B.Vector3.FromArray(frame.receiveTarget));
      }
      if (result.event) return finish(result.event);
      const changed = frame.phase !== result.frame.phase;
      frame = result.frame;
      pose = motion.pose(frame,miss.checked);
      draw();
      if (changed) display();
    }
    draw();
    await scene.whenReadyAsync();
    scene.render();
    $("loading").hidden = true;
    $("slow").checked = reduced.matches;
    display();
    engine.runRenderLoop(()=>{
      const now = performance.now(), dt = Math.max(0,(now-last)/1000);
      last = now;
      if (frame && !paused) {
        advance(dt>.25 ? dt : dt*($("slow").checked ? .35 : 1));
      } else if (end && elapsed < .4) {
        elapsed += dt;
        pose = motion.settle(finalPose,end.status==="docked",elapsed/.4);
        draw();
      }
      scene.render();
    });
  }

  init().catch(error=>{
    console.error(error);
    $("loading").textContent = "Couldn’t start 3D. Check WebGL and your connection, or open the 2D lab.";
    $("status").textContent = "Unavailable";
  });
})();
