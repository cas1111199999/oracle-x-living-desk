const test=require("node:test"),assert=require("node:assert/strict");
const {decodeActorX}=require("../tools/actorx-mesh.cjs");

function block(tag,size,count,write){
  const b=Buffer.alloc(32+size*count);
  b.write(tag);b.writeUInt32LE(size,24);b.writeUInt32LE(count,28);
  for(let j=0;j<count;j++)write?.(b.subarray(32+j*size),j);
  return b;
}
function mesh(wide=true){
  return Buffer.concat([
    block("ACTRHEAD",0,0),block("ACTRHEAD",0,0),
    block("REFSKELT",120,5,(b,i)=>{
      b.write(i?"node"+i:"root");b.writeInt32LE(i?i-1:-1,72);
      b.writeFloatLE(1,88);b.writeFloatLE(50,100);
    }),
    block("PNTS0000",12,3,(b,i)=>b.writeFloatLE(i?100:0,i===1?0:4)),
    block("VTXNORMS",12,3,b=>b.writeFloatLE(1,8)),
    block("VTXW0000",16,3,(b,i)=>b.writeUInt32LE(i)),
    block("RAWWEIGHTS",12,15,(b,i)=>{
      b.writeFloatLE([.1,.02,.3,.18,.4][i%5]);b.writeUInt32LE(Math.floor(i/5),4);
      b.writeUInt32LE(i%5,8);
    }),
    block("MATT0000",88,1,b=>b.write("fabric")),
    block(wide?"FACE3200":"FACE0000",wide?18:12,1,b=>{
      const n=wide?4:2;b.writeUIntLE(2,n,n);b.writeUIntLE(1,2*n,n);
    })
  ]);
}
for(const wide of [false,true])test("ActorX converts axes, winding and strongest four influences, wide="+wide,()=>{
  const {g}=decodeActorX(mesh(wide)),p=g.meshes[0].primitives[0],a=p.attributes;
  assert.equal(g.nodes[1].translation[1],.5);
  assert.deepEqual(g.nodes[1].children,[2]);
  assert.equal(a.POSITION[8],-1);
  assert.deepEqual([...p.indices],[2,0,1]);
  assert.deepEqual([...a.JOINTS_0.slice(0,4)],[4,2,3,0]);
  assert.ok(Math.abs(a.WEIGHTS_0.slice(0,4).reduce((a,b)=>a+b,0)-1)<1e-6);
});
test("ActorX rejects truncation, bad parents, face indices and invalid weights",()=>{
  assert.throws(()=>decodeActorX(mesh().subarray(0,-1)),/overrun/);
  for(const [tag,off,value,re] of [["REFSKELT",192,1,/hierarchy/],["FACE3200",0,7,/face/],
    ["RAWWEIGHTS",0,0x7fc00000,/non-finite/],["RAWWEIGHTS",8,8,/influence/]]){
    const b=mesh();b.writeUInt32LE(value,b.indexOf(tag)+32+off);
    assert.throws(()=>decodeActorX(b),re);
  }
});

test("ActorX corrective names and point-space deltas survive axis conversion",()=>{
  const b=Buffer.concat([mesh(),block("MRPHINFO",68,1,b=>{b.write("Smile");b.writeUInt32LE(1,64)}),
    block("MRPHDATA",28,1,b=>{b.writeFloatLE(3,8);b.writeFloatLE(.5,16);b.writeUInt32LE(1,24)})]);
  const m=decodeActorX(b).g.meshes[0];
  assert.deepEqual(m.extras.targetNames,["Smile"]);
  assert.ok(Math.abs(m.primitives[0].targets[0].POSITION[4]-.03)<1e-7);
  assert.equal(m.primitives[0].targets[0].NORMAL[5],-.5);
  b.writeUInt32LE(300,b.length-4);
  assert.throws(()=>decodeActorX(b),/morph point/);
});
