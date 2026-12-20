importScripts('../rig-lab/rig-lab-core.js');
onmessage=({data})=>{
  const {ok,error,json}=RigLabCore.validateGlbBuffer(data);
  postMessage({ok,error,json});
};
