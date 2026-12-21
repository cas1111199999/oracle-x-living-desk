const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const types={html:"text/html",js:"text/javascript",css:"text/css",json:"application/json",glb:"model/gltf-binary",
  wav:"audio/wav",ogg:"audio/ogg",mp3:"audio/mpeg"};
function serve(req,res){
  const end=(n,data="")=>{res.writeHead(n);res.end(data);};
  const port=req.socket.localPort;
  if(!["127.0.0.1:"+port,"localhost:"+port].includes(req.headers.host))return end(403);
  if(!["GET","HEAD"].includes(req.method))return end(405);
  const file=req.url.split("?")[0].slice(1)||"index.html";
  const allowed=/^(index\.html|operator-rig\.js|character-handoff\.js|(?:living|behaviors|handoffs|coordination|rig-lab|\.runtime)\/[\w.-]+\.(?:js|css)|private-assets\/(?:desk-private\.js|private-catalog\.json|mod-\d+-[0-9a-f]{12}\.(?:glb|ogg|wav|mp3)))$/;
  if(!allowed.test(file))return end(404);
  const abs=path.join(root,file);
  if(!fs.existsSync(abs)||fs.realpathSync(abs)!==abs||!fs.statSync(abs).isFile())return end(404);
  res.setHeader("Content-Type",types[file.split(".").at(-1)]);
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Cross-Origin-Resource-Policy","same-origin");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(file==="index.html"){
    let html=fs.readFileSync(abs,"utf8");
    if(fs.existsSync(path.join(root,"private-assets/desk-private.js")))
      html=html.replace("</head>",'<script src="./private-assets/desk-private.js"></script></head>');
    if(["babylon.js","babylonjs.loaders.min.js"].every(n=>fs.existsSync(path.join(root,".runtime",n))))
      html=html.replace(/https:\/\/cdn.babylonjs.com\/(loaders\/)?/g,"./.runtime/");
    return end(200,html);
  }
  if(req.method==="HEAD")return end(200);
  fs.createReadStream(abs).on("error",()=>res.destroy()).pipe(res);
}
function createServer(){return http.createServer(serve);}
module.exports={createServer};
if(require.main===module){
  const port=Number(process.argv[2]||8080);
  createServer().listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+port));
}
