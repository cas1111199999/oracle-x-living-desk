"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const scripts=["private-assets/desk-private.js","private-assets/collection-status.js"];
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",
  ".glb":"model/gltf-binary",".wav":"audio/wav",".ogg":"audio/ogg",".mp3":"audio/mpeg",
  ".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml"};
function serve(port=8080,root=path.resolve(__dirname,"..")){
  root=fs.realpathSync(root);
  return http.createServer((req,res)=>{
    const fail=status=>res.writeHead(status).end();
    if(!/^127\.0\.0\.1(:\d+)?$/.test(req.headers.host))return fail(403);
    if(!["GET","HEAD"].includes(req.method))return fail(405);
    let url;
    try{url=decodeURIComponent(req.url.split("?")[0]);}catch{return fail(400);}
    if(!url.startsWith("/")||/[\\:\0]/.test(url)||url.split("/").some(s=>s.startsWith(".")||/[. ]$/.test(s)))
      return fail(403);
    if(url==="/")url="/index.html";

    if(url.toLowerCase()==="/private-catalog.json")return fail(403);
    try{
      const file=fs.realpathSync(path.join(root,url));
      const rel=path.relative(root,file);
      if(path.isAbsolute(rel)||rel.split(path.sep).some(s=>s.startsWith(".")))return fail(403);
      const local=rel.split(path.sep).join("/").toLowerCase();
      if(local==="private-catalog.json" || (local.startsWith("private-assets/") &&
         !scripts.includes(local) && !/^private-assets\/(models|audio)\/[^/]+\.(glb|wav|mp3|ogg|bnk|wem)$/.test(local)))
        return fail(403);
      if(!fs.statSync(file).isFile())return fail(404);
      res.setHeader("Content-Type",types[path.extname(file).toLowerCase()]||"application/octet-stream");
      res.setHeader("Cache-Control","no-store");
      res.setHeader("Cross-Origin-Resource-Policy","same-origin");
      res.setHeader("X-Content-Type-Options","nosniff");
      if(url==="/index.html"){
        const tags=scripts.filter(src=>fs.existsSync(path.join(root,src)))
          .map(src=>'<script src="./'+src+'"></script>').join("");
        return res.end(fs.readFileSync(file,"utf8").replace("</head>",tags+"</head>"));
      }
      fs.createReadStream(file).on("error",()=>res.destroy()).pipe(res);
    }catch{return fail(404);}
  }).listen(port,"127.0.0.1");
}
module.exports={serve};
if(require.main===module){
  const server=serve(Number(process.argv[2]||8080));
  server.on("listening",()=>console.log("http://127.0.0.1:"+server.address().port+"/"));
}
