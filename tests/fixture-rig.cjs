module.exports=function profile() {
  const nodes = [];
  function add(name, translation, parent) {
    const i = nodes.push({name,translation}) - 1;
    if (parent != null) (nodes[parent].children ||= []).push(i);
    return i;
  }
  add("Hips",[0,1.019,0]);
  add("Spine",[0,.32,0],0);
  add("Head",[0,.2162,-.0219],1);
  for (const [s,x] of [["Left",-1],["Right",1]]) {
    const arm = add(s+"UpperArm",[.165*x,.063,-.046],1);
    const elbow = add(s+"Forearm",[0,-.243,0],arm);
    add(s+"Hand",[0,-.328,0],elbow);
    const thigh = add(s+"Thigh",[.108*x,0,0],0);
    const shin = add(s+"Shin",[0,-.434,0],thigh);
    add(s+"Foot",[0,-.434,0],shin);
  }
  const skin = {name:"LivingDesk.v1",skeleton:0,joints:nodes.map((_,i)=>i)};
  nodes.push({skin:0,mesh:0});
  return {skins:[skin], nodes, meshes:[{}], scenes:[{nodes:[0,15]}]};
};
