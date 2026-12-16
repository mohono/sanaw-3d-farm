// Supply a port or a full base URL with a trailing slash. Use --equipment for production WebGL.
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { readFileSync } from "node:fs";
const ids = Object.keys(JSON.parse(readFileSync("src/tour/views.json")));
const target = process.argv[2] || "5180";
const site = new URL(/^\d+$/.test(target) ? "http://127.0.0.1:" + target + "/" : target);
const base = site.href + "?";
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
  page.on("response", r => {
    const url = new URL(r.url());
    if (url.origin === site.origin && (r.status() >= 400 || !url.pathname.startsWith(site.pathname))) errors.push(r.url());
  });
  const open = async q => page.goto(base + q, {waitUntil:"domcontentloaded"});
  const step = async id => page.waitForSelector('[data-step="' + id + '"]');
  const screenshot = async id => {
    if (process.env.TOUR_SHOTS) await page.screenshot({path: process.env.TOUR_SHOTS + "/" + id + ".jpg", quality:85});
  };
  if (process.argv.includes("--office")) {
    await page.setViewport({width:1180,height:720});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await open("tour=1&at=platform&tier=low");
    for (const [subject,clip] of ["office-farms","office-map","office-dashboards","arrival"].entries()) {
      if (subject) await page.select(".subjects select",String(subject));
      await page.waitForSelector(`[data-step="platform"][data-subject="${subject}"][data-moving=false]`);
      await page.waitForFunction(clip=>{
        const video = document.querySelector("video");
        return video?.src.endsWith("/fa/light/"+clip+".mp4") && video.currentTime>0 && video.readyState>=2;
      },{},clip);
      await page.waitForFunction(subject=>{
        const scene=window.__scene;
        return ["monitor-map","monitor-chart","office-dashboards"].every(id=>scene.getObjectByName("sanaw-"+id)?.material.map.image?.width)
          && scene.getObjectByName("sanaw-playback")?.visible===(subject>0);
      },{},subject);
      const state=await page.evaluate(()=>{
        const camera=window.__camera;
        const screens=["monitor-map","monitor-chart","office-dashboards"].map(id=>window.__scene.getObjectByName("sanaw-"+id));
        const active=window.__scene.getObjectByName("sanaw-playback");
        return {
          inside:camera.position.z<164 && camera.position.z>150 && camera.position.x>112 && camera.position.x<140,
          sources:screens.map(s=>s.material.map.image.src),
          playing:active.visible && active.material.map.image===document.querySelector("video"),
          index:screens.findIndex(s=>s.position.x===active.position.x),
          time:document.querySelector("video").currentTime,
        };
      });
      assert(state.inside);
      assert.equal(new Set(state.sources).size,3);
      assert.equal(state.playing,subject>0);
      if (subject) assert.equal(state.index,subject-1);
      if (subject===1) assert(state.time>=13);
      if (subject===2) assert(state.time>=22);
      await screenshot("office-"+subject);
    }
    await page.select(".demo select","1");
    await page.waitForFunction(()=>window.__scene.getObjectByName("sanaw-playback").material.map?.image?.src.endsWith("office-dashboards.mp4"));
    await page.click(".directions button:last-child");
    await page.waitForSelector('[data-step="hardware"][data-moving=false]');
    console.log("Office entry, three SANAW dashboards, monitor playback and exit passed");
  } else if (process.argv.includes("--equipment")) {
    // Works on a production build too. Check the actual Persian presenter view.
    await page.setViewport({width:1366,height:768});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await open("tour=1&at=poultry-climate&tier=low");
    const visit = async (id, subject, channel) => {
      if (subject) await page.select(".subjects select",String(subject));
      await page.waitForSelector(`[data-step="${id}"][data-subject="${subject}"][data-moving=false]`);
      await page.waitForFunction(channel=>{
        const video=document.querySelector(".demo video");
        return video?.src.endsWith("/widgets/fa/"+channel+".mp4") && video.currentTime>0;
      },{},channel);
      assert.equal(await page.$(".tour-still"),null,"Expected the 3D presentation");
      await screenshot("equipment-"+channel);
      console.log(id,subject,channel);
    };
    await visit("poultry-climate",0,"brooder");
    await visit("poultry-climate",3,"incubator");
    await page.click(".guide-tools button");
    await page.click(".contents section:nth-of-type(9) button");
    await visit("hive",0,"hive");
    await visit("hive",2,"heater");
    await page.click(".directions button:last-child");
    await page.waitForSelector('[data-step="bees"][data-moving=false]');
    assert.equal(await page.$(".demo"),null);
    await page.select(".subjects select","1");
    await page.waitForSelector(".tour-example .comparison");
    assert.equal(await page.$("video"),null);
  } else if (process.argv.includes("--pause")) {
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
    await page.select(".subjects select","2");
    await page.waitForSelector('[data-subject="2"][data-moving=false]');
    await page.waitForFunction(()=>document.querySelector("video")?.currentTime>.25);
    await page.$eval("video",v=>v.pause());
    await page.waitForSelector('.subjects [aria-label="Resume"]');
    await page.$eval("video",v=>v.play());
    await page.waitForSelector('.subjects [aria-label="Pause"]');
    console.log("Machine, camera and video pause/resume passed");
    await page.evaluate(()=>{
      const draw = CanvasRenderingContext2D.prototype.fillText;
      window.pondLines = {};
      CanvasRenderingContext2D.prototype.fillText = function(text,x,y,...rest){
        if(this.canvas.width===768 && this.canvas.height===512 && x===724) window.pondLines[y]=text;
        draw.call(this,text,x,y,...rest);
      };
      window.__tour.go("pond");
    });
    await page.waitForSelector('[data-step="pond"][data-moving=false]');
    const samples = JSON.parse(readFileSync("src/tour/widget-samples.json")).pond.frames;
    await page.waitForFunction(samples=>{
      const time = document.querySelector("video")?.currentTime;
      const frame = samples[Math.floor(time)];
      return time>1 && frame?.every((line,i)=>line===window.pondLines[124+i*58]);
    }, {timeout:14000}, samples);
    await screenshot("widgets-pond-3d");
    await page.waitForSelector('[data-channel="inlet"]');
    assert.equal(await page.$eval(".vista",el=>el.dataset.subject),"0");
    console.log("Recorded pond readings and automatic equipment playlist passed");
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
          await page.click('article[data-topic="1"] .topic-link');
          await page.waitForSelector('[data-subject="2"][data-moving=false]');
          assert.equal(await page.$eval("article.speaking",el=>Number(el.dataset.topic)),1);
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
    await page.waitForFunction(()=>document.querySelector("video")?.src.endsWith("/water.mp4") && document.querySelector("video").currentTime>0);
    assert((await frame())[2]<65,"Widget choice keeps the camera on its subject");
    console.log("Continuous camera, reversal, zoom and live start passed");
  } else {
    for(const [lang,width,height] of [["fa",1366,768],["en",390,844],["fa",360,640],["en",1280,720]]) {
      await page.setViewport({width,height});
      await open("tour=1&lite=1&lang="+lang+"&at=unknown");
      await step("overview");
      await page.addStyleTag({content:".tour-still,.speaking{animation-duration:30ms!important}"});
      const total = await page.evaluate(()=>document.querySelectorAll("canvas").length);
      assert.equal(total,0);
      assert.equal(await page.evaluate(()=>document.documentElement.lang),lang);
      let count=0, views=0, withoutVideo=0;
      for(const [n,id] of ids.entries()) {
        await step(id);
        await page.waitForFunction(()=>document.querySelector(".tour-still")?.naturalWidth>0 && !document.querySelector(".still-base"));
        const info=await page.evaluate(()=>({
          count:document.querySelectorAll("article").length,
          overflow:[...document.querySelectorAll(".guide,.guide-body,.guide-tools,footer,.vista,.demo-title,.explanation,.speaking,.topic-stack,.tour-example,.comparison")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className),
          explanationFirst:document.querySelector(".speaking p").getBoundingClientRect().bottom <
            document.querySelector(".demo,.tour-example,.topic-stack,.technical").getBoundingClientRect().top,
          language:document.querySelector("video")?.src,
          fallback:document.querySelector(".demo-title")?.innerText.includes("(Persian)"),
          still:document.querySelector(".tour-still").src,
        }));
        assert.deepEqual(info.overflow,[],id+" "+width+" "+info.overflow);
        assert(info.explanationFirst,id);
        count+=info.count;
        assert(info.still.endsWith("/tour/"+(lang==="en"?"en/":"")+id+".webp"));
        if(info.language) assert(info.language.includes("/"+lang+"/") || (lang==="en" && info.fallback),id);
        if([0,2,3,13,15,17,21,24,26,28].includes(n)) await screenshot(lang+width+"-"+id);
        if(n===2) await page.click(".routes button:last-child");
        if(n===3){
          await page.click(".technical summary");
          assert((await page.$eval(".technical",el=>el.textContent)).includes("cmdStructure 101"));
        }
        if (width===360) {
          const subjects=await page.$$eval(".subjects option",options=>options.length);
          for(let i=0;i<subjects;i++) {
            if (i) await page.select(".subjects select",String(i));
            await page.waitForSelector('[data-subject="'+i+'"]');
            const view=await page.evaluate(()=>({
              video:!!document.querySelector(".demo video"),
              controls:!!document.querySelector(".demo,.clip-tools"),
              overflow:[...document.querySelectorAll(".guide-body,.demo-title,.tour-example,.comparison,.speaking")]
                .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className),
            }));
            assert.deepEqual(view.overflow,[],id+" view "+i+" "+view.overflow);
            assert.equal(view.video,view.controls,id+" view "+i);
            views++;
            if (!view.video) withoutVideo++;
          }
        }
        if(n<29) await page.click(".directions button:last-child");
      }
      assert.equal(count,72);
      if(width===360) {
        assert.equal(views,102);
        assert.equal(withoutVideo,73);
        console.log(views,"views checked including",withoutVideo,"without video");
        await page.select(".subjects select","0");
        await page.waitForSelector('.speaking[data-topic="0"]');
      }
      await page.click('.topic-stack .topic-link');
      await page.waitForSelector('.speaking[data-topic="1"]');
      assert.equal(await page.$eval(".guide-body",el=>el.scrollTop),0);
      await page.click(".guide-tools button");
      await page.click(".contents section:nth-of-type(4) button");
      await step("greenhouse-irrigation");
      await page.keyboard.press("PageUp"); await step("hardware");
      await page.click(".playback button:last-child"); await step("overview");
      console.log(lang,width,count,"topics passed");
    }
    await open("tour=1&lite=1&at=livestock-records");
    await page.waitForSelector(".tour-example table");
    assert.equal(await page.$(".demo"),null);
    await page.select(".subjects select","3");
    await page.waitForSelector('[data-subject="3"]');
    assert((await page.$eval(".tour-example",el=>el.innerText)).includes("۴۴۱"));
    await open("tour=1&lite=1&at=pond");
    await page.waitForSelector('[data-channel="pond"]');
    assert.equal(await page.$eval(".demo-title strong",el=>el.innerText.trim()),"داشبورد ساناو");
    await page.select(".subjects select","1");
    await page.waitForSelector(".tour-example table");
    assert.equal(await page.$(".demo"),null);
    await open("tour=1&lite=1&at=greenhouse-irrigation");
    await page.waitForFunction(()=>document.querySelector("video")?.currentTime>0);
    await page.select(".demo select","1");
    await page.waitForFunction(()=>document.querySelector("video")?.src.endsWith("/water.mp4") && document.querySelector("video").currentTime>0);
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
