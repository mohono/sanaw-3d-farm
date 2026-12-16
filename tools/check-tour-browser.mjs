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
  page.on("pageerror", e => {console.error(e.stack); errors.push(e.message)});
  page.on("response", r => {
    const url = new URL(r.url());
    if (url.origin === site.origin && (r.status() >= 400 || !url.pathname.startsWith(site.pathname))) errors.push(r.url());
  });
  const open = async q => page.goto(base + q, {waitUntil:"domcontentloaded"});
  const step = async id => page.waitForSelector('[data-step="' + id + '"]');
  const screenshot = async id => {
    if (process.env.TOUR_SHOTS) await page.screenshot({path: process.env.TOUR_SHOTS + "/" + id + ".jpg", quality:85});
  };
  async function selectIntro(i) {
    await page.select(".subjects select",String(i));
    await page.waitForSelector(`[data-step="overview"][data-subject="${i}"][data-moving=false]`);
  }
  async function checkHardware(){
    await screenshot("hardware3d");
    for(const [index,name] of [[1,"west-cabinet"],[2,"close-cabinet"],[3,"tower"],[4,"cloud"],[5,"meter"],[6,"pump-cabinet"],[9,"network"],[10,"stream"],[11,"rule"]]){
      await selectIntro(index);
      if(index===1 || index===2) await page.waitForFunction(()=>window.__scene.getObjectByName("cabinet-door-ghAW")?.rotation.y < -1.96);
      if(index===6)await page.waitForFunction(()=>window.__scene.getObjectByName("cabinet-door-water")?.rotation.y < -1.96);
      if(index===9)await page.waitForSelector('.packets [data-version="1"]');
      if(index===3 || index===10)assert(await page.evaluate(()=>!!window.__scene.getObjectByName("fog-pc-tower")));
      if(index===4)await page.waitForSelector('.arrival[data-changed=true]');
      await screenshot(name);
    }
    await page.waitForSelector('.telemetry[data-channel="ghA.climate"]');
    console.log("West cabinet and boards, HAT traffic, Fog tower and rule chain passed");
  }
  if(process.argv.includes("--intro")){
    await page.setViewport({width:1366,height:768});
    await open("tour=1&at=overview&tier=low&lang=en"+(process.argv.includes("--lite")?"&lite=1":""));
    await step("overview");
    await page.waitForSelector(".intro");
    assert.equal(await page.$$eval(".subjects option",els=>els.length),13);
    await page.waitForFunction(()=>document.querySelector(".scene-progress")?.style.width!=="0%");
    const start=Date.now();
    async function waitFor(selector,name){
      await page.waitForSelector(selector,{timeout:45000});
      console.log(name, (Date.now()-start)/1000);
      await screenshot("intro-"+name);
    }
    for (const [prefix,channel,value] of [["climate","ghA.climate","28.5 °C · 59 %"],["flow","water.flow","2.7 m³/h"]]) {
      await waitFor(`[data-channel="${channel}"] .trace-sample[data-arrived=true]`,prefix+"-sample");
      for (const hop of ["endDevice","accessPoint","hat","fog","cloud"]) {
        await waitFor(`.intro[data-hop="${hop}"] [data-channel="${channel}"]`,prefix+"-"+hop);
        assert.equal(await page.$(".arrival,.live-widget"),null,"Reading displayed before dashboard delivery");
        assert.equal(await page.$eval(".trace-sample bdi",el=>el.innerText),value);
      }
      await waitFor('.intro[data-hop="dashboard"] .arrival[data-changed=true]',prefix+"-dashboard");
      assert.equal(await page.$eval(".arrival bdi",el=>el.innerText),value);
      await new Promise(resolve=>setTimeout(resolve,560));
      await screenshot("intro-"+prefix+"-detail");
    }
    await waitFor('.intro[data-view="network"] .packets [data-version="1"]',"packets");
    await waitFor('.intro[data-view="stream"] [data-delivered="22"]',"stream");
    const counts=await page.$$eval(".traffic-counts bdi",els=>els.map(e=>Number(e.textContent)));
    assert(counts[0]>counts[1] && counts[1]>counts[2]);
    await waitFor('.intro[data-relay=true][data-reported=false]',"start");
    await waitFor('.intro[data-relay=true][data-reported=true]',"on");
    await waitFor('.stop-fan[data-click=true]',"click");
    await waitFor('.intro[data-stage=applied][data-relay=false][data-reported=true]',"stop");
    await waitFor('.intro[data-stage=confirmed][data-reported=false]',"off");
    await waitFor('.subjects [aria-label="Replay"]',"finished");
    const duration=(Date.now()-start)/1000;
    assert(duration>=87 && duration<100, duration);
    await page.click('.subjects [aria-label="Replay"]');
    await page.waitForSelector('.intro[data-scene="0"] .trace-sample[data-arrived=false]');
    await selectIntro(12);
    await page.waitForSelector('.stop-fan[data-click=true]');
    await page.waitForSelector('.intro[data-stage=confirmed][data-reported=false]');
    await page.click(".directions button:last-child");
    await step("greenhouse-irrigation");
    assert.equal(await page.$(".intro"),null);
  } else if(process.argv.includes("--signal")){
    await page.setViewport({width:1366,height:768});
    await open("tour=1&at=climate&lang=en&lite=1");
    await page.waitForSelector(".telemetry");
    for(const phase of [1,4,5,7]){
      await page.waitForSelector(`.telemetry[data-phase="${phase}"]`,{timeout:16000});
      const values=await page.evaluate(()=>document.querySelector(".live-widget")?.contentDocument?.body.innerText);
      assert(values.includes(phase===1?"26.5":"28.3"),values);
      assert(values.includes(phase===7?"On":"Off"),values);
      assert.equal(!!await page.$(".signal-trail"),phase===1||phase===5);
      console.log(phase,values);
      await screenshot("signal"+phase);
    }
    await page.click(".try button:first-child");
    await page.waitForSelector('.telemetry[data-phase="8"]',{timeout:9000});
    await page.setViewport({width:360,height:640});
    await screenshot("signal8");
    assert(await page.evaluate(()=>document.querySelector(".try").getBoundingClientRect().bottom<=document.querySelector(".guide footer").getBoundingClientRect().top));
    if (/^\d+$/.test(target)) {
      // Render every simulated payload through the pinned platform components.
      const count = await page.evaluate(async () => {
        const {demos,evaluate}=await import("/src/tour/telemetry.ts");
        const frame=document.querySelector(".live-widget").contentWindow;
        let count=0;
        for(const [key,d] of Object.entries(demos)){
          for(const time of [0,4,9,12]){
            const {design,sample,extra}=evaluate(d,time);
            frame.renderWidget(design,sample,d.title,"en",extra);
            const rendered=frame.document.querySelector("main").innerText;
            if(!rendered || /NaN|undefined/.test(rendered)) throw Error(key+" "+rendered);
            count++;
          }
        }
        return count;
      });
      console.log(count,"device renders passed");
    }
    await page.setViewport({width:1366,height:768});
    await open("tour=1&at=hardware&lang=en&lite=1");
    await page.waitForSelector(".subjects select");
    await selectIntro(9);
    await page.waitForSelector(".packets");
    const count=()=>page.$eval("[data-count]",el=>Number(el.dataset.count));
    await page.waitForFunction(()=>Number(document.querySelector("[data-count]")?.dataset.count)>4);
    await screenshot("lite-network");
    await page.click('.subjects [aria-label="Pause"]');
    const before=await count();
    await new Promise(resolve=>setTimeout(resolve,750));
    assert.equal(await count(),before);
    await page.click('.subjects [aria-label="Resume"]');
    await page.waitForFunction(()=>Number(document.querySelector("[data-delivered]")?.dataset.delivered)>=22);
    assert.equal(await page.$$eval('.packets [data-version="0"]',els=>els.length),0);
    await page.setViewport({width:360,height:640});
    await screenshot("lite-network-mobile");
    await page.setViewport({width:1366,height:768});
    await screenshot("lite-stream");
    console.log("All six HAT traffic channels updated and the map paused and resumed");
  } else if (process.argv.includes("--office")) {
    await page.setViewport({width:1180,height:720});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await open("tour=1&at=platform&tier=low");
    await page.waitForSelector('[data-step="overview"][data-subject="3"][data-moving=false]');
    await selectIntro(4);
    const screen = (name,asset) => page.waitForFunction((name,asset) =>
      window.__scene.getObjectByName("sanaw-"+name)?.material.map.image?.src?.endsWith("/fa/light/"+asset+".webp"),
      {},name,asset);
    await screen("monitor-chart","monitor-chart");
    await screen("office-dashboards","office-dashboards");
    await screen("monitor-prior","monitor-prior");
    await page.waitForSelector(".arrival[data-changed=true]");
    await screen("monitor-prior","monitor-received");
    assert.equal(await page.$("video"),null);
    await page.waitForSelector(".climate-detail");
    await new Promise(resolve=>setTimeout(resolve,600));
    await screenshot("office-dashboard");
    await selectIntro(8);
    await screen("monitor-prior","flow-prior");
    await screen("monitor-prior","flow-received");
    await page.waitForSelector(".flow-detail");
    await new Promise(resolve=>setTimeout(resolve,600));
    await screenshot("office-flow");
    await selectIntro(0);
    await checkHardware();
  } else if (process.argv.includes("--equipment")) {
    // Works on a production build too. Check the actual Persian presenter view.
    await page.setViewport({width:1366,height:768});
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await open("tour=1&at=poultry-climate&tier=low");
    const visit = async (id, subject, channel) => {
      if (subject) await page.select(".subjects select",String(subject));
      await page.waitForSelector(`[data-step="${id}"][data-subject="${subject}"][data-moving=false]`);
      await page.waitForFunction(channel=>document.querySelector(".telemetry")?.dataset.channel===channel && document.querySelector(".live-widget")?.contentDocument?.querySelector("main svg"),{},channel);
      assert.equal(await page.$(".tour-still"),null,"Expected the 3D presentation");
      await screenshot("equipment-"+channel);
      console.log(id,subject,channel);
    };
    await visit("poultry-climate",0,"house1.air");
    await visit("poultry-climate",3,"house1.incubator");
    await page.click(".guide-tools button");
    await page.click(".contents section:nth-of-type(7) button");
    await visit("hive",0,"hive.scale");
    await visit("hive",2,"hive.air");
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
    await page.waitForSelector('.telemetry[data-phase="1"]');
    await page.click('.subjects [aria-label="Pause"]');
    const phase=()=>page.$eval('.telemetry',el=>el.dataset.phase);
    const held=await phase();
    await new Promise(resolve=>setTimeout(resolve,1300));
    assert.equal(await phase(),held);
    await page.click('.subjects [aria-label="Resume"]');
    await page.waitForSelector('.telemetry[data-phase="7"]');
    await screenshot("feedback");
    await page.click(".try button:first-child");
    await page.waitForSelector('.telemetry[data-phase="8"]');
    console.log("Machine, camera, receipt and both rule outcomes passed");
  } else if (process.argv.includes("--3d")) {
    await page.setViewport({width:1180,height:720});
    const arrive = id => page.waitForSelector('[data-step="' + id + '"][data-moving=false]');
    await open("tour=1&at=greenhouse-irrigation&tier=low");
    await page.waitForFunction(()=>window.__camera?.position.y>250 && window.__frames>0);
    await page.evaluate(()=>window.originalCanvas=document.querySelector("canvas"));
    await page.waitForFunction(()=>window.__camera.position.z<73 && window.__camera.position.z>68);
    await screenshot("aisle-flight");
    await page.waitForFunction(()=>window.__frames>5 && document.querySelector(".telemetry")?.dataset.phase==="1");
    assert(await page.evaluate(()=>["livestock","poultry","beekeeping"].every(k=>window.__scene.getObjectByName("part:"+k))));
    console.log("3D loaded");
    await page.waitForFunction(()=>document.querySelector(".telemetry")?.dataset.phase==="4");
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
    await checkHardware();
    await page.click(".directions button:last-child");
    await arrive("greenhouse-irrigation");
    await page.waitForSelector('.telemetry[data-phase="4"]');
    assert((await frame())[2]<65,"Widget choice keeps the camera on its subject");
    console.log("Continuous camera, reversal, zoom and live start passed");
  } else {
    for(const [lang,width,height] of [["fa",1366,768],["en",390,844],["fa",360,640],["en",1280,720]]) {
      await page.setViewport({width,height});
      await open("tour=1&lite=1&lang="+lang+"&at=unknown");
      await step("overview");
      await page.addStyleTag({content:".tour-still,.speaking{animation-duration:30ms!important}"});
      const total = await page.evaluate(()=>document.querySelectorAll("canvas:not(.annotation)").length);
      assert.equal(total,0);
      assert.equal(await page.evaluate(()=>document.documentElement.lang),lang);
      let count=0, views=0, withoutVideo=0;
      for(const [n,id] of ids.entries()) {
        await step(id);
        await page.waitForFunction(()=>document.querySelector(".tour-still")?.naturalWidth>0 && !document.querySelector(".still-base"));
        const info=await page.evaluate(()=>({
          count:document.querySelectorAll("article").length,
          overflow:[...document.querySelectorAll(".guide,.guide-body,.guide-tools,footer,.vista,.demo-title,.explanation,.speaking,.topic-stack,.tour-example,.comparison")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className),
          explanationFirst:document.querySelector(".speaking p").getBoundingClientRect().bottom <=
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
        if(n===0) await page.waitForSelector(".signal");
        if(n===1){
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
              overflow:[...document.querySelectorAll(".guide-body,.demo-title,.tour-example,.comparison,.speaking,.signal,.wire,.arrival,.decision,.hops,.operator,.trace-sample")]
                .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className),
            }));
            assert.deepEqual(view.overflow,[],id+" view "+i+" "+view.overflow);
            assert.equal(view.video,view.controls,id+" view "+i);
            views++;
            if (!view.video) withoutVideo++;
          }
        }
        if(n<ids.length-1) await page.click(".directions button:last-child");
      }
      assert.equal(count,77);
      if(width===360) {
        assert.equal(views,104);
        assert.equal(withoutVideo,104);
        console.log(views,"views checked including",withoutVideo,"without video");
        await page.select(".subjects select","0");
        await page.waitForSelector('.speaking[data-topic="0"]');
      }
      await page.click('.topic-stack .topic-link');
      await page.waitForSelector('.speaking[data-topic="1"]');
      assert.equal(await page.$eval(".guide-body",el=>el.scrollTop),0);
      await page.click(".guide-tools button");
      await page.click(".contents section:nth-of-type(2) button");
      await step("greenhouse-irrigation");
      await page.keyboard.press("PageUp"); await step("overview");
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
    await page.waitForSelector('[data-channel="pond.temp"]');
    await page.waitForSelector(".live-widget");
    await page.select(".subjects select","1");
    await page.waitForSelector(".tour-example table");
    assert.equal(await page.$(".demo"),null);
    await open("tour=1&lite=1&at=greenhouse-irrigation");
    await page.waitForSelector('.telemetry[data-phase="4"]');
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
