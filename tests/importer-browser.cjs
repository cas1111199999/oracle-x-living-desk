// Exercise the importer with a repository-owned skin. Keep third-party files out of CI.
const {chromium}=require("playwright");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const core=require("../rig-lab/rig-lab-core.js");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:["--enable-unsafe-swiftshader"]});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const issues=[];
    page.on("pageerror",e=>issues.push(e.message));
    const prefix="https://cdn.jsdelivr.net/npm/three@0.170.0/";
    const root=path.dirname(path.dirname(require.resolve("three")));
    await page.route("**/*",route=>{
      const url=route.request().url();
      if(url==="https://desk.test/rig-lab/asset-importer/index.html" || url==="https://desk.test/rig-lab/rig-lab-core.js")
        return route.fulfill({path:path.join(__dirname,"..",new URL(url).pathname)});
      if(!url.startsWith(prefix)){issues.push("unexpected network request");return route.abort();}
      return route.fulfill({path:path.join(root,url.slice(prefix.length)),
        contentType:"application/javascript",headers:{"Access-Control-Allow-Origin":"*"}});
    });
    await page.goto("https://desk.test/rig-lab/asset-importer/index.html");
    await page.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Choose"));
    const input=page.locator("#file");
    const file={name:"test.glb",mimeType:"model/gltf-binary",buffer:Buffer.from(require("../operator-rig.js").build())};
    await input.setInputFiles(file);
    await page.waitForFunction(()=>!document.querySelector("#export").disabled);
    assert.match(await page.innerText("#status"),/16 bones/);
    const [d]=await Promise.all([page.waitForEvent("download"),page.click("#export")]);
    const result=core.validateGlbBuffer(readFileSync(await d.path()));
    assert.ok(result.ok,result.error);
    assert.equal(result.json.skins[0].joints.length,16);
    assert.equal(result.json.animations.length,2);
    await input.setInputFiles({...file,buffer:file.buffer.subarray(0,16)});
    await page.waitForFunction(()=>!document.querySelector("#status").textContent.includes("test.glb"));
    assert.ok(await page.isDisabled("#export"));
    // Repository-owned ASCII FBX geometry. No external texture or licensed data.
    const ascii=`; FBX 7.4.0 project file
FBXHeaderExtension:  {
	FBXVersion: 7400
}
Objects:  {
	Geometry: 1, "Geometry::Triangle", "Mesh" {
		Vertices: *9 {
			a: 0,0,0,100,0,0,0,100,0
		}
		PolygonVertexIndex: *3 {
			a: 0,1,-3
		}
	}
	Model: 2, "Model::Triangle", "Mesh" {
		Version: 232
	}
}
Connections:  {
	C: "OO",1,2
	C: "OO",2,0
}
`;
    await input.setInputFiles({name:"triangle.fbx",mimeType:"application/octet-stream",buffer:Buffer.from(ascii)});
    await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("triangle.fbx |"));
    const [fbx]=await Promise.all([page.waitForEvent("download"),page.click("#export")]);
    const converted=core.validateGlbBuffer(readFileSync(await fbx.path()));
    assert.ok(converted.ok,converted.error);
    assert.equal(converted.json.meshes.length,1);
    console.log("FBX geometry exported to a self-contained GLB.");
    assert.deepEqual(issues,[]);
    console.log("Importer loaded and exported a 16-joint skin and rejected a truncated replacement.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
