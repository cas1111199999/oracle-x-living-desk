const {test}=require("node:test");
const assert=require("node:assert/strict");
const {parse}=require("../tools/prepare-idle.cjs");
function chunk(name,size,count){
  const data=Buffer.alloc(32+size*count);
  data.write(name);data.writeUInt32LE(size,24);data.writeUInt32LE(count,28);
  return data;
}
function fixture(name="Test_Idle"){
  const bones=chunk("BONENAMES",120,2);
  bones.write("root",32);bones.write("head",152);
  const info=chunk("ANIMINFO",168,1);
  info.write(name,32);info.writeInt32LE(2,160);
  info.writeFloatLE(30,184);info.writeInt32LE(3,196);
  return Buffer.concat([chunk("ANIMHEAD",0,0),bones,info,chunk("ANIMKEYS",32,6)]);
}
test("ActorX clip metadata and mapped bones",()=>{
  const clip=parse(fixture());
  assert.equal(clip.bones.get("head"),1);
  assert.equal(clip.frames,3);
  assert.equal(clip.rate,30);
});
test("Do not treat a different action or truncated track as an idle",()=>{
  assert.throws(()=>parse(fixture("Attack")),/idle/);
  assert.throws(()=>parse(fixture().subarray(0,-1)),/chunk/);
});
test("Reject cycles and malformed key counts before building transforms",()=>{
  const cycle=fixture();cycle.writeUInt32LE(1,64+120+72);
  assert.throws(()=>parse(cycle),/parent/);
  const short=fixture();short.writeInt32LE(4,short.indexOf("ANIMINFO")+32+164);
  assert.throws(()=>parse(short),/idle/);
});
