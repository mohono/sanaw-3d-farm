import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "vite";
import { PerspectiveCamera, Vector3 } from "three";

const read = path => JSON.parse(readFileSync(path,"utf8"));
const vite = await createServer({ cacheDir: "node_modules/.vite-checks", server:{middlewareMode:true,hmr:false,ws:false},appType:"custom",logLevel:"error",optimizeDeps:{noDiscovery:true,include:[]}});
try {
  const {steps,sections} = await vite.ssrLoadModule("/src/tour/scenario.ts");
  const {clipsFor} = await vite.ssrLoadModule("/src/tour/media.ts");
  const {stateAt} = await vite.ssrLoadModule("/src/story/cues.ts");
  // The actual fills and one-based bullet positions from the supplied five-page PDF.
  const expected = [
    "218169:123456789abcd",
    "5983b0:123 bbe33d:4 ffff38:56 ff972f:78 a1467e:9",
    "a1467e:1 5983b0:23 bbe33d:4579a ffff38:6 ffb66c:8",
    "ffff6d:16 ffb66c:2345 bbe33d:78 a1467e:9",
    "ffff38:1279 5983b0:3 bbe33d:456 ff972f:8",
    "729fcf:124 ff972f:35 bbe33d:678",
    "ffff6d:123 a1467e:45 069a2e:678",
    "ffff6d:12 729fcf:345678 ffd428:9ab",
  ];
  assert.equal(steps.length,28);
  assert.equal(sections.length,expected.length);
  assert.equal(steps.flatMap(s=>s.topics).length,77);
  for (const [i,groups] of expected.entries()) {
    const actual = steps.filter(s=>s.section===i).map(s=>s.color.slice(1)+":"+s.topics.map(t=>t.number.toString(16)).join(""));
    assert.deepEqual(actual,groups.split(" "),sections[i].en);
  }
  const {introAt, introScenes, source, target}=await vite.ssrLoadModule("/src/tour/intro.ts");
  const { Flight } = await vite.ssrLoadModule("/src/tour/flight.ts");
  const { default: views } = await vite.ssrLoadModule("/src/tour/views.json");
  const camera = new PerspectiveCamera(50,1.1);
  const flight = new Flight(false);
  flight.opening(camera);
  function retarget(pose,via,minWidth,pan=false,travel) {
    const position = camera.position.clone(), rotation = camera.quaternion.clone(), lens = camera.fov;
    flight.flyTo(camera, pose,0,0,via,minWidth,pan,travel);
    if (travel===0) { assert(flight.advance(camera,0)); return; }
    assert(!flight.advance(camera,0));
    assert(camera.position.distanceTo(position)<1e-7 && rotation.angleTo(camera.quaternion)<1e-6);
    assert.equal(camera.fov,lens);
  }
  for (const [id,pose] of Object.entries(views)) {
    retarget(pose);
    assert(!flight.advance(camera,10),"A stalled frame cannot skip the flight");
    let frames = 0;
    while(!flight.advance(camera,1/30)) {
      assert(++frames<300 && Number.isFinite(camera.position.y + camera.fov),id);
      if(id==="fertigation") assert(camera.position.y<3.9);
      if(id==="greenhouse-irrigation" && camera.position.z<73) {
        assert(camera.position.y<3.6,"Enter below the greenhouse canopy");
        if(camera.position.z>69.5) assert(Math.abs(camera.position.x-54.6)<.2,"Keep between the tanks");
      }
    }
    assert(frames>50,id);
    assert(flight.target.distanceTo(new Vector3(...pose.slice(3,6)))<1e-6,id);
    assert(id==="overview" || camera.fov<pose[6],id);
    const arrived = camera.position.clone();
    for(let i=0;i<120;i++) flight.advance(camera,1/30);
    assert(camera.position.distanceTo(arrived)>.01,id);
  }
  retarget(views.pond);
  for(let i=0;i<60;i++) flight.advance(camera,1/30);
  retarget(views.hive);
  const reduced = new Flight(true);
  reduced.flyTo(camera,views.pond);
  assert(!reduced.advance(camera,1/30));
  for(let i=0;i<30;i++) reduced.advance(camera,1/30);
  const held = camera.position.clone();
  assert(reduced.advance(camera,1/30));
  assert(camera.position.equals(held),"Reduced motion disables orbiting");
  console.log("Continuous camera position, direction, zoom and hold across all stops and an interrupted flight passed");
  const registry = read("src/tour/registry.json");
  const {shots,frameId} = await vite.ssrLoadModule("/src/tour/shots.ts");
  assert.deepEqual(Object.keys(shots).sort(),steps.map(s=>s.id).sort());
  for (const {id,topics} of steps) {
    assert.deepEqual(new Set(shots[id].map(s=>s.topic)),new Set(topics.map(t=>t.number)),id);
    for (const [i,{pose,fa,en,via=[],minWidth,cabinet}] of shots[id].entries()) {
      const frame = frameId(id,i);
      assert(fa && en && [...via,pose].every(p=>p.length===7 && p.every(Number.isFinite)),frame);
      const previous=shots[id][i-1]?.cabinet;
      const pan=!!previous && !!cabinet && previous!==cabinet;
      const travel=id==="overview" ? introScenes[i].travel : undefined;
      retarget(pose,via,minWidth,pan,travel);
      let n=0;
      while (!flight.advance(camera,1/30)) {
        assert(++n<1200 && Number.isFinite(camera.position.y+camera.fov),frame);
        const {x,y,z}=camera.position;
        if(pan)assert(y<5 && z>45,frame+" must stay in front of the greenhouse until the aerial view");
        if (id==="overview" && z>=163.88 && z<=165.1 && x>112 && x<140 && y<5) {
          assert(Math.abs(x-126)<1 && y<3.3,frame+" must pass through the open office doors");
        }
      }
      if (travel!==undefined) assert(Math.abs(n/30-travel)<.15,frame+" travel time");
      assert(flight.target.distanceTo(new Vector3(...pose.slice(3,6)))<1e-6,frame);
      if (id==="overview" && introScenes[i].view==="dashboard") {
        const width=2*camera.position.distanceTo(flight.target)*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
        assert(width >= 1.5, frame+" must fit the monitors");
      }
      assert(statSync("public/tour/"+frame+".webp").size>0,frame);
      assert(statSync("public/tour/en/"+frame+".webp").size>0,frame);
    }
  }
  console.log(Object.values(shots).flat().length,"subject views, entry and exit paths, images and topic coverage passed");
  const { playlists } = await vite.ssrLoadModule("/src/tour/dashboard.ts");
  const { demos, evaluate, duration } = await vite.ssrLoadModule("/src/tour/telemetry.ts");
  const { cabinets, circuits, circuit, terminals } = await vite.ssrLoadModule("/src/smart/topology.ts");
  assert.equal(cabinets.length,22);
  assert.equal(new Set(cabinets.map(c=>c.id)).size,cabinets.length);
  for(const cab of cabinets) {
    assert(Object.keys(cab.boards).length<=30,cab.id);
    for(const [key,model] of Object.entries(cab.boards)){
      assert.equal(circuit(key).cab,cab);
      assert(registry.some(d=>d.id===model),key);
    }
  }
  for (const id of ["ghAW","ghAE","ghBW","ghBE"]) {
    const cab=cabinets.find(c=>c.id===id);
    assert.equal(Object.keys(cab.boards).filter(k=>k.includes(".fan")).length,3,id);
  }
  for(const [key,d] of Object.entries(demos)){
    const [id,n]=key.split("/");
    assert(shots[id][n],key);
    const input=circuit(d.source);
    assert(input.structure!==null||d.optional,key);
    assert(terminals[d.source]?.every(Number.isFinite),d.source);
    assert.equal(evaluate(d,3.4).reading,d.initial+" "+d.unit,key);
    assert.equal(evaluate(d,3.5).reading,d.sample+" "+d.unit,key);
    if(!d.rule)continue;
    const {target,fault}=d.rule;
    assert(terminals[target]?.every(Number.isFinite),target);
    assert([88,89,91].includes(circuit(target).structure),key);
    assert.equal(evaluate(d,6.9).state.on[target],false,key);
    assert.equal(evaluate(d,7).state.on[target],!fault,key);
    assert.equal(evaluate(d,8.9).reported,false,key);
    assert.equal(evaluate(d,9).reported,true,key);
    assert.equal(evaluate(d,9).fault,!!fault,key);
    const retry=evaluate(d,duration(d),true);
    assert.equal(retry.event.phase,8,key);
    assert.equal(retry.state.on[target],false,key);
  }
  const mapIndex=shots.overview.findIndex(shot=>shot.overlay==="network");
  const stops=shots.overview.slice(0,mapIndex).filter(shot=>shot.cabinet);
  assert.deepEqual(stops.map(shot=>circuit(shot.cabinet).cab.id),["ghAW","ghAW","water"]);
  assert(stops[1].pose[6]<stops[0].pose[6],"Zoom inside the first cabinet");
  const { networkAt, ethernetAt, ethernetSeconds, packetCount } = await vite.ssrLoadModule("/src/tour/network.ts");
  const initial=networkAt(0), first=networkAt(1.7), round=networkAt(6.6);
  assert.equal(initial.count,0);
  assert.equal(first.count,1);
  assert.equal(first.readings[0].value,initial.readings[0].incoming);
  assert.equal(round.count,cabinets.length);
  assert.equal(new Set(round.links.map(link=>link.cab.id)).size,cabinets.length);
  assert(round.readings.every((item,i)=>item.version===1 && item.value!==initial.readings[i].value));
  assert.equal(introScenes.length, shots.overview.length);
  assert.equal(introScenes.reduce((t,s)=>{assert.equal(s.start,t);return t+s.seconds},0),90);
  const wide = introScenes[mapIndex];
  assert.equal(wide.view,"network");
  assert.equal(introScenes[mapIndex+1].view,"stream");
  assert(networkAt(wide.seconds-wide.travel).count>=cabinets.length);
  for (const t of [7,9,10,13.9]) {
    const dots = ethernetAt(t);
    assert.equal(dots.length,packetCount(t)-packetCount(t-ethernetSeconds));
    assert(dots.length>=5 && dots.every(p=>p>=0 && p<1));
  }
  assert.equal(circuit(source).structure,96);
  assert.equal(circuit("water.flow").structure,101);
  assert.equal(circuit(target).structure,88);
  assert.equal(circuit(source).cab,circuit(target).cab);
  assert.notEqual(circuit(source).cab,circuit("water.flow").cab);
  const packet = introAt(8).reading;
  assert.equal(packet.temperature,28.5);
  assert.equal(packet.humidity,59);
  for(const [start,end,channel,value,asset] of [[0,32,source,"28.5 °C · 59 %","monitor"],[32,55,"water.flow","2.7 m³/h","flow"]]){
    const route=Array.from({length:(end-start)*10},(_,i)=>introAt(start+i/10));
    assert.deepEqual([...new Set(route.map(f=>f.hop))],["sensor","endDevice","accessPoint","hat","fog","cloud","dashboard"]);
    assert(route.every((f,i)=>!i || f.index+f.transit>=route[i-1].index+route[i-1].transit));
    assert(route.every(f=>f.channel===channel && f.value===value && f.screen===asset+(f.delivered?"-received":"-prior")));
    assert(route.every(f=>!f.network && (!f.delivered || f.view==="dashboard")));
  }
  assert(!/poll|درخواست/.test(JSON.stringify(steps[0])));
  for(const lang of ["en","fa"]) {
    const captures = "public/platform/rec/"+lang+"/light/";
    const readings = read("src/story/rec/"+lang+"/light/greenhouse.json").cues.filter(e=>e.from===source);
    for(const [key,f,i] of [["prior",introAt(28),0],["received",introAt(30),1]]){
      assert.equal(readings[i].v,f.dashboard.temperature+" °C · "+f.dashboard.humidity+" %");
      for(const type of ["monitor","flow"]) assert(statSync(captures+type+"-"+key+".webp").size>0);
    }
    for (const n of [4,8]) assert(statSync("public/tour/"+(lang==="en"?"en/":"")+frameId("overview",n)+"-received.webp").size>0);
  }
  assert(!introAt(24).fog && introAt(25).triggered);
  assert.equal(introAt(28).dashboard.temperature,27.9);
  assert.deepEqual(introAt(30).dashboard,packet);
  for(const [t,phase,on,reported] of [[74,"sending",false,false],[75,"applied",true,false],
    [77,"confirmed",true,true],[81,"ready",true,true],[84,"sending",true,true],
    [86,"applied",false,true],[88,"confirmed",false,false]]) {
    const f=introAt(t);
    assert.deepEqual([f.phase,f.on,f.confirmedOn],[phase,on,reported],String(t));
  }
  assert.equal(introAt(81).dashboard.temperature,26.5);
  assert.equal(introAt(81).triggered,false);
  assert.equal(introAt(81).speed,1);
  assert.equal(introAt(84).cursor,1);
  assert.equal(introAt(90).speed,0);
  assert.equal(evaluate(demos["climate/0"],11.5).reading,"26.5 °C");
  assert.equal(evaluate(demos["greenhouse-irrigation/2"],11).sample[1],"12.4 m³/h");
  assert.equal(evaluate(demos["energy/1"],10).fault,true);
  for(const file of ["index.html","widgets.js","style.css"]) assert(statSync("public/platform/renderer/"+file).size);
  for (const step of steps) {
    const {id} = step;
    if (playlists[id]) assert.equal(playlists[id].length,shots[id].length,id);
    for(const index of shots[id].keys()) {
      const clips=clipsFor(step,index);
      assert.deepEqual(clips.map(c=>c.id),playlists[id]?.[index] ?? [],id);
      for (const {title,rec,path} of clips) {
        assert(title.fa && title.en);
        assert(rec.duration>0 && rec.cues.every(c=>c.t<=rec.duration));
        assert(path.includes("/platform/rec/"),path);
        for(const ext of [".webp",".mp4"]) assert(statSync("public"+path+ext).size>0,path);
      }
    }
  }
  console.log(cabinets.length,"cabinets,",circuits.size,"circuits,",Object.keys(demos).length,"telemetry scenarios passed");
  assert.deepEqual(steps.map(s=>s.id),Object.keys(views));
  for (const step of steps) {
    assert.equal(views[step.id].length,7);
    assert(statSync("public/tour/"+step.id+".webp").size>0);
    for(const text of [sections[step.section],step.title,...step.topics.flatMap(t=>[t.title,t.detail])]) assert(text.en && text.fa,step.id);
    for(const id of step.devices) assert(registry.some(d=>d.id===id),id);
  }
  const cues = id => read("src/story/rec/fa/light/"+id+".json").cues;
  assert.equal(stateAt(cues("ghMonitor"),11).reading,"436 ppm");
  assert.equal(stateAt(cues("pivot"),7).on["maize.pivot"],true);
  console.log("28 stops, 77 bilingual topics, PDF fills, device references, media and cue replay passed");
} finally { await vite.close(); }
