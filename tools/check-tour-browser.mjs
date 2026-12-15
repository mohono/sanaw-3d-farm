// Run against npm run dev. Supply a port and optionally --3d to exercise WebGL.
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { readFileSync } from "node:fs";
const ids = Object.keys(JSON.parse(readFileSync("src/tour/views.json")));
const base = "http://127.0.0.1:" + (process.argv[2] || 5180) + "/?";
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: true,
  env:{...process.env,__NV_PRIME_RENDER_OFFLOAD:"1",__GLX_VENDOR_LIBRARY_NAME:"nvidia",__EGL_VENDOR_LIBRARY_FILENAMES:"/usr/share/glvnd/egl_vendor.d/10_nvidia.json"},
  args:["--use-angle=gl-egl","--use-gl=angle","--ignore-gpu-blocklist","--enable-webgl","--disable-background-timer-throttling"],
  protocolTimeout:180000,
});
const errors = [];
try {
  const page = await browser.newPage();
  // Keep the loaded page stable when regenerating screenshots on a dev server.
  await page.evaluateOnNewDocument(()=>{window.WebSocket=class extends EventTarget {send(){} close(){}}});
  page.setDefaultTimeout(120000);
  page.on("pageerror", e => {console.error(e.message); errors.push(e.message)});
  page.on("response", r => {if(r.status()>=400 && r.url().startsWith("http://127.")) errors.push(r.url())});
  const open = async q => page.goto(base + q, {waitUntil:"domcontentloaded"});
  const step = async id => page.waitForSelector('[data-step="' + id + '"]');
  const screenshot = async id => {
    if (process.env.TOUR_SHOTS) await page.screenshot({path: process.env.TOUR_SHOTS + "/" + id + ".jpg", quality:85});
  };
  if (process.argv.includes("--pause")) {
    await page.setViewport({width:1024,height:700});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await open("tour=1&at=machinery&tier=low&lang=en");
    const position = () => page.evaluate(()=>[window.__vf_farm.t,...window.__camera.position.toArray()]);
    await page.waitForSelector('[data-step="machinery"][data-moving=false]');
    await page.click('.subjects [aria-label="Pause"]');
    await page.waitForSelector('.subjects [aria-label="Resume"]');
    const paused = await position();
    await new Promise(resolve=>setTimeout(resolve,900));
    assert.deepEqual(await position(),paused,"Pause keeps the machine and camera together");
    await page.click('.subjects [aria-label="Resume"]');
    await page.waitForFunction(t=>window.__vf_farm.t>t+.1,{},paused[0]);
    await page.evaluate(()=>window.__tour.go("storage"));
    await page.waitForSelector('[data-step="storage"][data-moving=false]');
    await page.select(".demo select","1");
    await page.waitForSelector('[data-subject="2"][data-moving=false]');
    await page.waitForFunction(()=>document.querySelector("video")?.currentTime>.25);
    await page.$eval("video",v=>v.pause());
    await page.waitForSelector('.subjects [aria-label="Resume"]');
    await page.$eval("video",v=>v.play());
    await page.waitForSelector('.subjects [aria-label="Pause"]');
    console.log("Machine, camera and video pause/resume passed");
  } else if (process.argv.includes("--3d")) {
    await page.setViewport({width:1180,height:720});
    const arrive = id => page.waitForSelector('[data-step="' + id + '"][data-moving=false]');
    await open("tour=1&at=greenhouse-irrigation&tier=low");
    await page.waitForFunction(()=>window.__camera?.position.y>250 && window.__frames>0);
    await page.evaluate(()=>window.originalCanvas=document.querySelector("canvas"));
    await page.waitForFunction(()=>window.__camera.position.z<73 && window.__camera.position.z>68);
    await screenshot("aisle-flight");
    await page.waitForFunction(()=>window.__frames>5 && document.querySelector("video")?.currentTime>1);
    assert(await page.evaluate(()=>["livestock","poultry","beekeeping"].every(k=>window.__scene.getObjectByName("part:"+k))));
    console.log("3D loaded");
    await page.waitForFunction(()=>document.querySelector("video")?.currentTime>3);
    console.log("Pressure pin",await page.$eval(".device-pin",e=>[e.hidden,e.innerText]));
    await screenshot("irrigation3d");
    const frame = () => page.evaluate(()=>[...window.__camera.position.toArray(),window.__camera.fov]);
    const start = await frame();
    await new Promise(resolve=>setTimeout(resolve,900));
    const hold = await frame();
    assert.notDeepEqual(hold,start,"Camera keeps moving during a hold");
    await page.click(".directions button:last-child");
    await page.waitForSelector('[data-step="fertigation"][data-moving=true]');
    assert.equal(await page.$("video"),null,"Video waits for the camera");
    await page.waitForFunction(()=>window.__camera.position.z>63.3 && window.__camera.position.z<64.7);
    await screenshot("indoor-flight");
    await arrive("fertigation");
    await screenshot("fertigation3d");
    await page.keyboard.press("PageDown");
    await page.waitForFunction(()=>window.__camera.position.y>10);
    await screenshot("climate-flight");
    const midway = await frame();
    await page.keyboard.press("PageUp");
    await step("fertigation");
    const reverse = await frame();
    assert(Math.abs(reverse[1]-midway[1])<10 && reverse[1]>5,"Reverse flight stays airborne");
    await arrive("fertigation");
    for(const id of ["climate","flock","poultry-climate","hive","pond","fish","machinery","overview"]) {
      await page.evaluate(id=>window.__tour.go(id),id);
      await step(id);
      if(id==="flock"){
        await page.waitForFunction(()=>window.__camera.position.y>100);
        await screenshot("flock-flight");
      }
      await arrive(id);
      await new Promise(resolve=>setTimeout(resolve,500));
      await screenshot(id+"3d");
      console.log(id,await page.evaluate(()=>window.__camera.position.toArray()));
      if(id==="poultry-climate" || id==="fish") {
        await page.select(".subjects select","1");
        await page.waitForSelector('[data-subject="1"][data-moving=false]');
        await screenshot(id+"-close");
        const y=(await frame())[1];
        if(id==="fish") {
          assert(y<2 && !(await page.$eval(".annotation",el=>el.hidden)));
        } else {
          assert(y>4.7 && y<5.4);
          await page.click("article:nth-of-type(2) .topic-link");
          await page.waitForSelector('[data-subject="2"][data-moving=false]');
          assert.equal(await page.$$eval("article",a=>a.findIndex(el=>el.classList.contains("speaking"))),1);
        }
      }
    }
    await page.click(".guide-tools a");
    await page.waitForSelector(".start-tour");
    assert.equal(new URL(page.url()).searchParams.get("tour"),null);
    await page.waitForFunction(()=>window.__frames>3 && !document.querySelector(".farm-loading"));
    await screenshot("explore");
    assert.equal(await page.$eval(".start-tour",a=>new URL(a.href).searchParams.get("tour")),"1");
    await page.click(".start-tour");
    await arrive("overview");
    assert(await page.evaluate(()=>window.originalCanvas===document.querySelector("canvas")),"Starting tour preserves canvas");
    await page.click(".directions button:last-child");
    await page.waitForFunction(()=>window.__camera.position.y<350 && window.__camera.position.y>150);
    await screenshot("platform-flight");
    await arrive("platform");
    await screenshot("platform3d");
    await page.click(".directions button:last-child");
    await arrive("hardware");
    await screenshot("hardware3d");
    await page.click(".directions button:last-child");
    await arrive("greenhouse-irrigation");
    await page.select(".demo select","1");
    await page.waitForSelector('[data-moving=true]');
    await page.waitForFunction(()=>document.querySelector("video")?.src.includes("ghRefill"));
    assert((await frame())[2]>85);
    console.log("Continuous camera, reversal, zoom and live start passed");
  } else {
    for(const [lang,width,height] of [["fa",1366,768],["en",390,844],["fa",360,640],["en",1280,720]]) {
      await page.setViewport({width,height});
      await open("tour=1&lite=1&lang="+lang+"&at=unknown");
      await step("overview");
      const total = await page.evaluate(()=>document.querySelectorAll("canvas").length);
      assert.equal(total,0);
      assert.equal(await page.evaluate(()=>document.documentElement.lang),lang);
      let count=0;
      for(const [n,id] of ids.entries()) {
        await step(id);
        await page.waitForFunction(()=>document.querySelector(".tour-still")?.naturalWidth>0 && !document.querySelector(".still-base"));
        const info=await page.evaluate(()=>({
          count:document.querySelectorAll("article").length,
          overflow:[...document.querySelectorAll(".guide,.guide-body,.guide-tools,footer,.vista")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className),
          language:document.querySelector("video")?.src,
          fallback:document.querySelector(".demo-title")?.innerText.includes("(Persian)"),
          still:document.querySelector(".tour-still").src,
        }));
        assert.deepEqual(info.overflow,[],id+" "+width+" "+info.overflow);
        count+=info.count;
        assert(info.still.endsWith("/tour/"+(lang==="en"?"en/":"")+id+".webp"));
        if(info.language) assert(info.language.includes("/"+lang+"/") || (lang==="en" && info.fallback),id);
        if([0,2,3,17,28].includes(n)) await screenshot(lang+width+"-"+id);
        if(n===2) await page.click(".routes button:last-child");
        if(n===3){
          await page.click(".technical summary");
          assert((await page.$eval(".technical",el=>el.textContent)).includes("cmdStructure 101"));
        }
        if(n<29) await page.click(".directions button:last-child");
      }
      assert.equal(count,72);
      await page.click(".guide-tools button");
      await page.click(".contents section:nth-of-type(4) button");
      await step("greenhouse-irrigation");
      await page.keyboard.press("PageUp"); await step("hardware");
      await page.click(".playback button:last-child"); await step("overview");
      console.log(lang,width,count,"topics passed");
    }
    await open("tour=1&lite=1&at=greenhouse-irrigation");
    await page.waitForFunction(()=>document.querySelector("video")?.currentTime>0);
    await page.select(".demo select","1");
    await page.waitForFunction(()=>document.querySelector("video")?.src.includes("ghRefill") && document.querySelector("video").currentTime>0);
    await page.click(".playback button");
    await page.click(".technical summary");
    await page.waitForSelector('.playback [aria-pressed=false]');
    await open("tour=1&lite=1&at=bees&lang=en");
    await step("bees");
    await page.click(".playback button");
    await step("apiary");
    await page.click(".playback button");
    console.log("Media, details and autoplay passed");
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
