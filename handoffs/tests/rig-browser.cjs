// Optional WebGL integration test. Requires Playwright and its Chromium binary.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

async function exercise(browser, width) {
  const page = await browser.newPage({
    viewport:{width,height:844}, isMobile:width<600, hasTouch:width<600
  });
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  if (process.env.BABYLON_DIR) {
    await page.route("https://cdn.babylonjs.com/**", route=>route.fulfill({
      path:path.join(process.env.BABYLON_DIR,path.basename(route.request().url())),
      contentType:"application/javascript"
    }));
  }
  await page.goto(pathToFileURL(path.resolve(__dirname,"../rig.html")).href);
  await page.waitForSelector("#pass:enabled");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  // Sweep the two loaded GLB skeletons without waiting on GPU frame timing.
  const results = await page.evaluate(()=>{
    const {skeletons} = BABYLON.EngineStore.LastCreatedScene;
    const actors = skeletons.map((s,i)=>HandoffMotion.operator(
      Object.fromEntries(s.bones.map(b=>[b.name,b.getTransformNode()])),i===0));
    return [20,30,60].map(hz=>{
      const h = OracleHandoffs.create();
      h.start({id:"test",mode:"simulation",from:"Ruby",to:"Diamond",...HandoffMotion.anchors});
      let worst = 0, event;
      for (let i=0;i<5*hz && !event;i++) {
        const p = HandoffMotion.pose(h.snapshot(),false);
        const palms = actors.map(a=>a.apply(p));
        for (const [index,goal] of [p.ruby,p.diamond].entries()) {
          worst = Math.max(worst, Math.hypot(...goal.map((x,j)=>x-palms[index][j])));
        }
        event = h.update(1/hz,{receiverPalm:actors[1].palm()}).event;
      }
      return {hz,status:event?.status,worst};
    });
  });
  console.log(width,results);
  for (const r of results) {
    assert.equal(r.status,"docked");
    assert.ok(Number.isFinite(r.worst) && r.worst < .002,"palm drift exceeds 2 mm");
  }
  const click = id=>page.locator("#"+id).click();
  const read = id=>page.locator("#"+id).textContent();
  await click("pass");
  await page.waitForSelector("#pass:enabled");
  assert.match(await read("status"),/Docked/);
  assert.equal(await read("owner"),"station");
  assert.equal(await read("error"),"0.0 cm");

  await click("miss");
  await click("pass");
  await page.waitForSelector("#pass:enabled");
  assert.match(await read("status"),/missed-catch/);
  assert.equal(await read("owner"),"Ruby");
  assert.ok(parseFloat(await read("error"))>12);

  await click("miss");
  await click("slow");
  await click("pass");
  await page.waitForFunction(()=>document.querySelector("#owner").textContent==="in-transit");
  await click("pause");
  assert.match(await read("status"),/Paused/);
  assert.ok(await page.isDisabled("#pass"));
  await click("pause");
  await page.waitForFunction(()=>document.querySelector("#owner").textContent==="Diamond");
  await click("cancel");
  assert.equal(await read("owner"),"Ruby");
  assert.match(await read("status"),/cancelled/);

  await click("pass");
  await page.evaluate(()=>{
    const now = performance.now.bind(performance);
    performance.now = ()=>now()+400;
  });
  await page.waitForSelector("#pass:enabled");
  assert.match(await read("status"),/frame-gap/);
  assert.equal(await read("owner"),"Ruby");
  assert.deepEqual(errors,[]);
  await page.close();
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:["--enable-unsafe-swiftshader"]});
  try {
    for (const width of [390,1100]) await exercise(browser,width);
    console.log("3D browser checks passed.");
  } finally {
    await browser.close();
  }
})().catch(error=>{ console.error(error); process.exitCode = 1; });
