// Node 22+. Bind only to loopback. No subprocess, model URL or filesystem
// path can be provided by a WebSocket peer.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const ids=new Set(["ruby","diamond","emerald","amethyst"]);
const loopback=new Set(["http://localhost:8080","http://127.0.0.1:8080"]);
function router(dir){
  fs.mkdirSync(dir,{mode:0o700,recursive:true});
  const file=path.join(dir,"memory.json");
  let state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):{};
  function save(){
    const tmp=file+"."+process.pid;
    fs.writeFileSync(tmp,JSON.stringify(state),{mode:0o600});fs.renameSync(tmp,file);
  }
  return function route(packet,send){
    if(packet?.type!=="user_utterance"||!packet.active||!ids.has(packet.focusedOperator)||
       typeof packet.text!=="string"||packet.text.length>400)return;
    const operator=packet.focusedOperator,t=packet.text.trim();
    const profile=state[operator]||={notes:[],pad:[0,0,0]};
    if(/^remember .+/i.test(t)){
      profile.notes=[...profile.notes,t.slice(9).slice(0,240)].slice(-32);save();
      send({type:"memory",note:"Saved locally"});
    }else if(t==="forget"){
      delete state[operator];save();send({type:"memory",note:"Memory cleared"});
      send({type:"affect",operator,pad:[0,0,0]});
    }else if(t==="recall"){
      send({type:"memory",note:profile.notes.at(-1)||"No saved note"});
      send({type:"affect",operator,pad:profile.pad});
    }else if(t.startsWith("mood ")){
      const pad=t.slice(5).trim().split(/\s+/).map(Number);
      if(pad.length!==3||!pad.every(n=>Number.isFinite(n)&&Math.abs(n)<=1))return;
      profile.pad=pad;save();send({type:"affect",operator,pad});
    }else if(t==="nod"){
      return {operator,started:Date.now()};
    }else if(/^create (cube|orb)$/.test(t)){
      setImmediate(()=>send({type:"prop",kind:t.split(" ")[1],operator}));
    }else if(t==="wide"){
      send({type:"director_packet",actions:[{type:"camera_set",preset:"groupShowcase"}]});
    }
  };
}
function create({dir=path.resolve(__dirname,"../private-assets"),WebSocketServer=require("ws").WebSocketServer}={}){
  const server=http.createServer((req,res)=>{res.writeHead(404);res.end();});
  const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
  const route=router(dir);
  server.on("upgrade",(req,socket,head)=>{
    if(req.url!=="/director"||!loopback.has(req.headers.origin)||
       !["localhost:"+server.address().port,"127.0.0.1:"+server.address().port].includes(req.headers.host))return socket.destroy();
    wss.handleUpgrade(req,socket,head,ws=>{
      let timer,seq=0;
      const send=p=>{if(ws.readyState===1&&ws.bufferedAmount<32768)ws.send(JSON.stringify(p));};
      ws.on("error",()=>ws.terminate());
      ws.on("close",()=>clearInterval(timer));
      ws.on("message",(data,binary)=>{
        if(binary)return;
        try{
          const job=route(JSON.parse(data.toString()),send);
          if(!job)return;
          clearInterval(timer);
          timer=setInterval(()=>{
            const time=Date.now(),u=Math.min(1,(time-job.started)/700);
            const x=.12*Math.sin(u*Math.PI)**2;
            send({type:"motion",operator:job.operator,time,seq:++seq,pose:[["Head",Math.sin(x),0,0,Math.cos(x)]]});
            if(u===1)clearInterval(timer);
          },1000/60);
        }catch{ws.close(1007,"Invalid message");}
      });
    });
  });
  return server;
}
module.exports={create,router};
if(require.main===module)create().listen(8765,"127.0.0.1",()=>console.log("ws://localhost:8765/director"));
