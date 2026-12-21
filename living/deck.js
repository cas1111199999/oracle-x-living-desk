// Two static textures. No frame callbacks, postprocessing, particle systems or remote assets.
(function(root){
  root.dressDeck=function(scene,floor){
    const B=BABYLON, TAU=2*Math.PI;
    const mat=(name,w,h,mesh,paint)=>{
      const t=new B.DynamicTexture(name,{width:w,height:h},scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);
      const ctx=t.getContext();
      paint(ctx,w,h);t.update();
      const m=new B.StandardMaterial(name,scene);
      m.disableLighting=true;m.backFaceCulling=false;
      m.emissiveTexture=t;m.diffuseColor=B.Color3.Black();m.freeze();
      mesh.material=m;mesh.isPickable=false;
    };
    const wall=B.MeshBuilder.CreateCylinder("horizon",{diameter:33,height:18,tessellation:96,cap:B.Mesh.NO_CAP},scene);
    wall.position.y=4.0;
    mat("gallery",4096,1024,wall,(c,w,h)=>{
      let seed=681;
      const random=()=>(seed=seed*16807%2147483647)/2147483647;
      const wash=c.createLinearGradient(0,0,0,h);
      for(const [f,color] of [[0,'#030711'],[.41,'#091329'],[.56,'#16304b'],[.66,'#1d4960'],[.76,'#071827'],[1,'#020711']])wash.addColorStop(f,color);
      c.fillStyle=wash;c.fillRect(0,0,w,h);
      for(let n=0;n<1700;n++){
        c.globalAlpha=.15+random()*.54;c.fillStyle='#c0d9ff';
        c.fillRect(w*random(),560*random(),1.25,1.25);
      }
      // A distant layered skyline below the station displays.
      for(let layer=0;layer<3;layer++){
        for(let x=0;x<w;){
          const width=Math.round(9+random()*33),y=Math.round(676-random()**2*116+layer*30);
          c.globalAlpha=.91;c.fillStyle=['#16324a','#102338','#081427'][layer];
          c.fillRect(x,y,width,h-y);
          if(random()>.81){c.fillRect(x+3,y-18,1,19);c.fillStyle='#e8877c';c.fillRect(x+3,y-18,1.5,2);}
          c.fillStyle=random()>.84?'#f5c88b':'#86dfff';
          for(let row=y+3;row<760;row+=5)for(let col=x+2;col<x+width-2;col+=4){
            if(random()<.73)continue;
            c.globalAlpha=.10+.48*random();c.fillRect(col,row,2,1.3);
          }
          x+=width+2;
        }
      }
      c.globalAlpha=1;
      for(let x=0;x<w;x+=256) {
        c.fillStyle='#061120';c.fillRect(x,0,7,h);
        c.fillStyle='#265573';c.fillRect(x+7,0,1,h);
        c.fillStyle='#3db0c8';c.fillRect(x+6,610,2,48);
      }
    });
    const previous=floor.material;
    mat("plinth",2048,2048,floor,(c,w,h)=>{
      const grad=c.createRadialGradient(1024,1024,0,1024,1024,1024);
      grad.addColorStop(0,'#1b324b');grad.addColorStop(.48,'#101f37');grad.addColorStop(1,'#040917');
      c.fillStyle=grad;c.fillRect(0,0,w,h);c.translate(1024,1024);
      for(const r of [185,192,453,487,509,636,840,849,1008]){
        c.strokeStyle=r===849?'#24607b':'#26405b';
        c.lineWidth=r===849?5:1.5;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
      }
      for(let n=0;n<144;n++){
        c.rotate(TAU/144);
        c.fillStyle=n%6?'#295271':'#518597';c.fillRect(0,489,2,n%6?5:14);
        if(n%6===0){c.fillStyle='#192e47';c.fillRect(0,510,2,490);}
        if(n%18===0){
          c.strokeStyle='#28778f';c.lineWidth=4;c.beginPath();c.arc(0,0,455,.1,.45);c.stroke();
        }
      }
    });
    previous.dispose();
  };
})(globalThis);
