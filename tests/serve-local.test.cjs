const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),http=require("node:http");
const {once}=require("node:events");
const {serve}=require("../tools/serve-local.cjs");

test("loopback only, optional private bootstrap, MIME and raw traversal checks",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"desk-web-"));
  const server=serve(0,root);
  t.after(()=>{server.close();fs.rmSync(root,{recursive:true,force:true});});
  await once(server,"listening");
  const {address,port}=server.address();
  assert.equal(address,"127.0.0.1");
  const get=(url,host=address)=>new Promise((resolve,reject)=>{
    http.get({host:address,port,path:url,headers:{Host:host}},res=>{
      let data="";
      res.on("data",chunk=>data+=chunk);
      res.on("end",()=>resolve({status:res.statusCode,type:res.headers["content-type"],data}));
    }).on("error",reject);
  });
  fs.writeFileSync(path.join(root,"index.html"),"<head></head>");
  assert.equal((await get("/")).data,"<head></head>");
  fs.mkdirSync(path.join(root,"private-assets"));
  fs.writeFileSync(path.join(root,"private-assets","collection-status.js"),"window.deskVerifiedArchives=[];");
  assert.match((await get("/")).data,/collection-status\.js/);
  assert.equal((await get("/private-assets/collection-status.js")).type,"text/javascript");
  fs.mkdirSync(path.join(root,"private-assets","downloads"));
  fs.writeFileSync(path.join(root,"private-assets","downloads","test.html"),"untrusted");
  assert.equal((await get("/private-assets/downloads/test.html")).status,403);
  for(const [ext,mime] of Object.entries({js:"text/javascript",glb:"model/gltf-binary",
    wav:"audio/wav",ogg:"audio/ogg",mp3:"audio/mpeg",json:"application/json"})){
    const url=(ext==="js"?"/private-assets/desk-private":"/sample")+"."+ext;
    fs.writeFileSync(path.join(root,url),"sample");
    assert.equal((await get(url)).type,mime);
  }
  assert.match((await get("/")).data,/desk-private\.js/);
  for(const url of ["/../secret","/%2e%2e%2fsecret","/..%5Csecret","/.git/config","/private-catalog.json"])
    assert.equal((await get(url)).status,403);
  assert.equal((await get("/","external.example")).status,403);
  assert.equal((await get("/%zz")).status,400);
});
