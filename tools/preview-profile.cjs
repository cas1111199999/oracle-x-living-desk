// Apply only to a decoded working copy for a lightweight preview. Full builds
// retain all authoring channels. Never strip face poses or animated weights.
function omitDormantBodyPoses(g){
  const mesh=g.meshes?.[0],names=mesh?.extras?.targetNames;
  if(g.meshes?.length!==1||g.animations?.length||!Array.isArray(names)||!names.length||
     !names.every(n=>/^body_(arm|hand|elbow|leg|knee)_\w+_[lr]_bs$/i.test(n))||
     mesh.weights?.some(w=>w!==0)||g.nodes.some(n=>n.weights?.some(w=>w!==0))||
     !mesh.primitives.every(p=>p.targets?.length===names.length))return 0;
  for(const p of mesh.primitives)delete p.targets;
  delete mesh.weights;
  delete mesh.extras.targetNames;
  return names.length;
}
module.exports={omitDormantBodyPoses};
