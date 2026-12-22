const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const types={html:"text/html",js:"text/javascript",css:"text/css",json:"application/json",glb:"model/gltf-binary",
  wav:"audio/wav",ogg:"audio/ogg",mp3:"audio/mpeg"};
function speech(req,res){
  const {spawn}=require("node:child_process");
  if(req.headers.origin!=="http://"+req.headers.host||req.headers["content-type"]!=="application/json"){
    res.writeHead(403);res.end();return;
  }
  let raw="";
  req.setEncoding("utf8");
  req.on("data",c=>{raw+=c;if(raw.length>2048)req.destroy();});
  req.on("end",()=>{
    let text;
    try{text=JSON.parse(raw).text;}catch{}
    if(typeof text!=="string"||text.length>400){res.writeHead(400);res.end();return;}
    const plain=text.replace(/[^a-zA-Z0-9 .?!-]/g," ").trim();
    if(!plain){res.writeHead(400);res.end();return;}
    const child=spawn("ffmpeg",["-nostdin","-loglevel","error","-f","lavfi","-i",
      "flite=voice=slt:text="+plain,"-t","30","-ar","24000","-ac","1","-f","s16le","pipe:1"],
      {stdio:["ignore","pipe","ignore"],timeout:30000});
    res.setHeader("Content-Type","application/octet-stream");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-PCM-Rate","24000");
    res.on("close",()=>{if(child.exitCode===null)child.kill();});
    child.stdout.pipe(res,{end:false});
    const end=()=>{if(!res.headersSent)res.statusCode=503;res.end();};
    child.once("error",end);child.once("close",end);
  });
}
function handle(req,res,root){
  const end=(n,data="")=>{res.writeHead(n);res.end(data);};
  const port=req.socket.localPort;
  if(!["127.0.0.1","127.0.0.1:"+port,"localhost:"+port].includes(req.headers.host))return end(403);
  if(req.method==="POST"&&req.url==="/speech")return speech(req,res);
  if(!["GET","HEAD"].includes(req.method))return end(405);
  let file;
  try{file=decodeURIComponent(req.url.split("?")[0].slice(1))||"index.html";}catch{return end(400);}
  if(/[\\:\0]/.test(file)||file==="private-catalog.json"||
    file.split("/").some(part=>(part.startsWith(".")&&part!==".runtime")||/[. ]$/.test(part)))return end(403);
  const allowed=/^(index\.html|operator-rig\.js|character-handoff\.js|(?:living|behaviors|handoffs|coordination|rig-lab|\.runtime)\/[\w.-]+\.(?:js|css)|private-assets\/(?:desk-private\.js|(?:models|audio)\/private-[0-9a-f]{16}\.(?:glb|ogg|wav|mp3)|private-catalog\.json|mod-\d+-[0-9a-f]{12}\.(?:glb|ogg|wav|mp3)))$/;
  if(!allowed.test(file))return end(file.startsWith("private-assets/")?403:404);
  const abs=path.join(root,file);
  if(!fs.existsSync(abs)||fs.realpathSync(abs)!==abs||!fs.statSync(abs).isFile())return end(404);
  res.setHeader("Content-Type",types[file.split(".").at(-1)]);
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Cross-Origin-Resource-Policy","same-origin");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(file.endsWith("worker.js"))res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
  if(file==="index.html"){
    let html=fs.readFileSync(abs,"utf8").replace('id="stageOpen"','id="stageOpen" data-loopback="true"');
    if(fs.existsSync(path.join(root,"private-assets/desk-private.js")))
      html=html.replace("</head>",'<script src="./private-assets/desk-private.js"></script></head>');
    if(["babylon.js","babylonjs.loaders.min.js"].every(n=>fs.existsSync(path.join(root,".runtime",n)))){
      res.setHeader("Cross-Origin-Opener-Policy","same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
      html=html.replace(/https:\/\/cdn.babylonjs.com\/(loaders\/)?/g,"./.runtime/");
    }
    return end(200,html);
  }
  if(req.method==="HEAD")return end(200);
  fs.createReadStream(abs).on("error",()=>res.destroy()).pipe(res);
}
function createServer(dir=root){
  const base=fs.realpathSync(dir);
  return http.createServer((req,res)=>handle(req,res,base));
}
function serve(port=8080,dir=root){return createServer(dir).listen(port,"127.0.0.1");}
module.exports={createServer,serve};
if(require.main===module){
  const port=Number(process.argv[2]||8080);
  createServer().listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+port));
}
