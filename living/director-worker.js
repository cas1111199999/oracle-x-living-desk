// Dedicated transport, independent of WebGL stalls. One unacknowledged motion
// per operator. Coalesce subsequent samples without delaying reliable commands.
let ws,slots;
const actors=["ruby","diamond","amethyst","emerald"];
const encode=new TextEncoder();
const pending=new Set(),latest=new Map();
function deliver(packet){
  const id=packet.operator;
  if(slots){
    const slot=slots[actors.indexOf(id)],bytes=encode.encode(JSON.stringify(packet));
    if(bytes.length>slot.byteLength-8)return;
    const header=new Int32Array(slot,0,2);
    Atomics.add(header,0,1);
    new Uint8Array(slot,8).set(bytes);
    Atomics.store(header,1,bytes.length);
    Atomics.add(header,0,1);
    return;
  }
  if(pending.has(id)){latest.set(id,packet);return;}
  pending.add(id);
  postMessage({data:JSON.stringify(packet),ack:id,received:Date.now()});
}
self.onmessage=({data})=>{
  if(data.url&&!ws){
    if(!["ws://localhost:8765/director","ws://127.0.0.1:8765/director"].includes(data.url))return;
    slots=data.slots;
    ws=new WebSocket(data.url);
    ws.onopen=()=>postMessage({status:"connected"});
    ws.onclose=()=>postMessage({status:"offline"});
    ws.onmessage=e=>{
      if(typeof e.data!=="string"||e.data.length>65536)return;
      let msg;
      try{msg=JSON.parse(e.data);}catch{return;}
      if(msg?.type!=="motion")return postMessage({data:e.data});
      if(!actors.includes(msg.operator))return;
      deliver(msg);
    };
  }else if(data.ack){
    pending.delete(data.ack);
    const packet=latest.get(data.ack);
    latest.delete(data.ack);
    if(packet)deliver(packet);
  }else if(ws?.readyState===1&&ws.bufferedAmount<32768&&typeof data.text==="string")ws.send(data.text);
};
