// Offline approximation for centered, iris-only diffuse maps. Apply only
// after checking the eye UV layout and the source instance's radius.
function irisAtlas(rgb,size,radius){
  if(!Number.isFinite(radius)||radius<.05||radius>.38||!Number.isInteger(size)||
      size<32||size>1024||rgb.length!==size*size*3)throw Error("Invalid iris layout");
  const pixels=Buffer.alloc(rgb.length);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const sclera=[247,236,237];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=((x+.5)/size-.5)/radius,v=((y+.5)/size-.5)/radius,r=Math.hypot(u,v);
    const source=(Math.round(clamp(.5+v*.49)*(size-1))*size+
      Math.round(clamp(.5+u*.49)*(size-1)))*3;
    const rim=1-.63*clamp((r-.77)/.20),white=clamp((r-.96)/.08);
    const shade=1-.18*clamp(-v)-.11*clamp(r-1.25);
    // A restrained baked reflection remains visible with mobile lighting.
    const glint=.88*clamp((.145-Math.hypot(u+.36,v+.38))/.05);
    for(let c=0;c<3;c++){
      const iris=Math.min(255,rgb[source+c]*1.28)*rim;
      const color=(iris*(1-white)+sclera[c]*white)*shade;
      pixels[(y*size+x)*3+c]=Math.round(color*(1-glint)+glint*255);
    }
  }
  return pixels;
}
module.exports={irisAtlas};
