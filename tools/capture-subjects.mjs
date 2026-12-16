// Regenerate the illustrated tour from the real models on the dev server.
// node tools/capture-subjects.mjs 5192 [step IDs or frame IDs ...]
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
const en = process.argv.includes("--en");
const out = process.env.SHOTS || (en ? "public/tour/en" : "public/tour");
mkdirSync(out,{recursive:true});
const browser = await puppeteer.launch({
  executablePath:"/usr/bin/google-chrome", headless:true, protocolTimeout:180000,
  env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:"1",__GLX_VENDOR_LIBRARY_NAME:"nvidia",__EGL_VENDOR_LIBRARY_FILENAMES:"/usr/share/glvnd/egl_vendor.d/10_nvidia.json"},
  args:["--use-angle=gl-egl","--use-gl=angle","--ignore-gpu-blocklist","--enable-webgl","--disable-background-timer-throttling"],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(160000);
  await page.setViewport({width:1152,height:810});
  const errors = [];
  page.on("pageerror", e=>{console.error(e.message);errors.push(e.message)});
  page.on("console",m=>{if(m.type()==="error") console.error(m.text().slice(0,320))});
  // Output assets must not trigger the Vite reload client during a capture.
  await page.evaluateOnNewDocument(()=>{window.WebSocket=class extends EventTarget {send(){} close(){}}});
  await page.goto("http://127.0.0.1:"+(process.argv[2]||5180)+"/?lang="+(en?"en":"fa")+"&tier=high&view=195,615,546,140,0,73,53",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__stillTarget && window.__frames>8 && !document.querySelector(".farm-loading"));
  const frames = await page.evaluate(async ()=>{
    document.querySelector(".topbar").style.display="none";
    const {shots,frameId} = await import("/src/tour/shots.ts");
    const {circuit} = await import("/src/smart/topology.ts");
    const {introAt} = await import("/src/tour/intro.ts");
    window.fanFrame=on=>introAt(on?79:72);
    const {annotate} = await import("/src/tour/annotations.ts");
    const canvas = document.createElement("canvas");
    canvas.style.cssText="position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:100";
    document.body.append(canvas);
    window.drawLayer = layer => {
      canvas.hidden = !layer;
      if (layer) annotate(canvas,window.__camera,layer);
    };
    window.__vf_farm.pause();
    return Object.entries(shots).flatMap(([step,sequence])=>sequence.map((shot,n)=>({step,id:frameId(step,n),pose:shot.pose,layer:shot.overlay==="network"?undefined:shot.overlay,cutaway:shot.cutaway,cabinet:shot.cabinet,door:shot.cabinet && circuit(shot.cabinet).cab.id})));
  });
  const targets=process.argv.slice(3).filter(s=>s!=="--en");
  for (const {step,id,pose,layer,cutaway,cabinet,door} of frames) {
    if(targets.length && !targets.includes(id) && !targets.includes(step)) continue;
    const frame = await page.evaluate(({pose,id,cabinet,cutaway})=>{
      const c=window.__camera;
      window.__stillStory.shot={cabinet,cutaway};
      window.__stillStory.intro = /^overview-[67]$/.test(id) ? window.fanFrame(id==="overview-7") : undefined;
      window.__vf_farm.seek(id.startsWith("poultry")?6.4:10);
      c.position.fromArray(pose);
      window.__stillTarget.fromArray(pose,3);
      c.lookAt(window.__stillTarget);
      c.fov=pose[6];c.near=.04;c.updateProjectionMatrix();c.updateMatrixWorld();
      window.__gl.shadowMap.needsUpdate=true;
      return window.__frames;
    },{pose,id,cabinet,cutaway});
    await page.waitForFunction(f=>window.__frames>f+5,{},frame);
    if(door){
      await page.waitForFunction(id=>window.__scene.getObjectByName("cabinet-door-"+id)?.rotation.y < -1.96,{timeout:15000},door);
    }
    await page.evaluate(layer=>window.drawLayer(layer),layer);
    if(errors.length) throw Error(errors.join(", "));
    await page.screenshot({path:out+"/"+id+".webp",type:"webp",quality:86});
    console.log(id);
  }
} finally { await browser.close(); }
