// Two reusable presentation slots. A trail is a single line mesh, never a second signal.
(function (root) {
  "use strict";
  const {Vector3:V, Color3:C, MeshBuilder:M} = BABYLON;
  function create(scene,index) {
    const id = "lane"+index;
    const material = (name,color) => {
      const m = new BABYLON.StandardMaterial(id+name,scene);
      m.disableLighting = true;
      m.emissiveColor = C.FromHexString(color);
      return m;
    };
    const tile = M.CreateBox(id+"-signal",{size:.114},scene);
    tile.material = material("light","#60ffde");
    tile.isPickable = false;
    const shell = M.CreateBox(id+"-shell",{size:.138},scene);
    shell.material = material("glass","#cbfff4");
    shell.material.alpha = .14;
    shell.enableEdgesRendering();
    shell.edgesWidth = 2.2;
    shell.edgesColor.set(.6,1,.94,1);
    shell.parent=tile;
    shell.isPickable=false;
    const points = Array.from({length:9},()=>V.Zero());
    const trail = M.CreateLines(id+"-trail",{points,updatable:true},scene);
    trail.isPickable=false;
    const chart = new BABYLON.TransformNode(id+"-chart",scene);
    chart.billboardMode = BABYLON.Mesh.BILLBOARDMODE_Y;
    let pinnedUntil=0, phase=0;
    const pinned=()=>performance.now()<pinnedUntil;
    const cards = [0,1].map(i=>{
      const texture = new BABYLON.DynamicTexture(id+"-plot"+i,{width:384,height:192},scene,false);
      const plane = M.CreatePlane(id+"-layer"+i,{width:1.34,height:.67},scene);
      plane.parent=chart;
      plane.material=material("card"+i,"#000000");
      plane.material.diffuseColor=C.Black();
      plane.material.emissiveTexture=texture;
      plane.material.backFaceCulling=false;
      plane.material.alpha=.94;
      plane.actionManager=new BABYLON.ActionManager(scene);
      plane.actionManager.registerAction(new BABYLON.ExecuteCodeAction(
        BABYLON.ActionManager.OnPickTrigger,()=>{pinnedUntil=pinned() ? 0 : performance.now()+3000;}));
      return {texture,plane};
    });
    function prepare(job,receiver,origin) {
      pinnedUntil=0;
      phase=0;
      tile.scaling.setAll(1);
      tile.metadata={eventId:job.id,owner:job.station};
      tile.position.copyFrom(origin);
      tile.setEnabled(true);
      for (const p of points) p.copyFrom(origin);
      const color=receiver.colorHex;
      const accent=job.kind==="risk.alert" ? "#ffc16a" : "#64ffdf";
      tile.material.emissiveColor=C.FromHexString(accent);
      trail.color=tile.material.emissiveColor;
      const title={diamond:"MARKET",ruby:"MOMENTUM",emerald:"RISK REVIEW",amethyst:"SCENARIO"}[receiver.id];
      cards.forEach(({texture},i)=>{
        const ctx=texture.getContext(), data=job.samples;
        ctx.fillStyle="#08192c"; ctx.fillRect(0,0,384,192);
        ctx.fillStyle=i ? color : accent;
        ctx.fillRect(0,0,384,6);
        ctx.font="bold 24px sans-serif";
        ctx.fillText(i ? (receiver.id==="amethyst" ? "BAND  /  SIM" : "LEVELS  /  SIM") : title,16,37);
        ctx.font="bold 22px monospace";
        ctx.fillText(job.id,258,37);
        for (let k=0;k<4;k++) {
          ctx.fillStyle="#1c3950";ctx.fillRect(16,63+32*k,352,2);
        }
        ctx.lineWidth=5;ctx.strokeStyle=accent;ctx.beginPath();
        data.forEach((v,n)=>{
          const x=19+344*n/(data.length-1),y=174-v*1.18;
          if(!i && receiver.id==="emerald" && v>=75) {
            ctx.fillStyle="#ff9366";
            ctx.fillRect(x-6,y-6,12,12);
          }
          if(i) {
            ctx.fillStyle=v>=75 ? "#ffc16a" : color;
            if(receiver.id==="amethyst") {
              const range=Math.abs(v-data[Math.max(0,n-1)])*.48;
              ctx.fillRect(x-5,y-range,11,Math.max(4,range*2));
            } else ctx.fillRect(x-5,y,11,174-y);
          } else if(n) ctx.lineTo(x,y);
          else ctx.moveTo(x,y);
        });
        ctx.stroke();texture.update();
      });
    }
    function plot(anchor,t,dt) {
      chart.setEnabled(t>0 && t<1);
      if (!chart.isEnabled()) return;
      const blend=pinned() ? 1 : Math.min(1,t*6,(1-t)*6);
      const spread=pinned() ? 1 : Math.sin(Math.PI*t)**2;
      phase+=dt;
      chart.position.copyFrom(anchor);
      chart.position.y+=.75*blend;
      chart.scaling.setAll(blend*.91);
      cards.forEach(({plane},i)=>{
        const side=i ? 1 : -1;
        plane.position.set(side*.691*spread,side*.075*spread,i*.055);
        plane.rotation.y=side*(.24*spread+.22*Math.sin(phase*3));
        plane.rotation.z=side*.06*spread;
        plane.isVisible=!i || spread>.15;
      });
    }
    function move(p,owner,flight=false) {
      tile.position.copyFrom(p);
      tile.metadata.owner=owner;
      trail.setEnabled(flight);
      if (flight) {
        for (let i=points.length-1;i>0;i--) points[i].copyFrom(points[i-1]);
        points[0].copyFrom(p);
        M.CreateLines("",{points,instance:trail});
      } else for(const q of points) q.copyFrom(p);
    }
    function hide() {
      for (const mesh of [tile,chart,trail]) mesh.setEnabled(false);
      tile.metadata=null;
    }
    hide();
    return {prepare,move,plot,hide,tile,pinned};
  }
  root.DeskHologram = {create};
})(globalThis);
