import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "vite";
import { PerspectiveCamera, Vector3 } from "three";

const read = path => JSON.parse(readFileSync(path,"utf8"));
const vite = await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:"custom",logLevel:"error",optimizeDeps:{noDiscovery:true,include:[]}});
try {
  const {steps,sections} = await vite.ssrLoadModule("/src/tour/scenario.ts");
  const {clipsFor} = await vite.ssrLoadModule("/src/tour/media.ts");
  const {stateAt} = await vite.ssrLoadModule("/src/story/cues.ts");
  // The actual fills and one-based bullet positions from the supplied five-page PDF.
  const expected = [
    "218169:12","218169:123","218169:123",
    "5983b0:123 bbe33d:4 ffff38:56 ff972f:78 a1467e:9",
    "a1467e:1 5983b0:23 bbe33d:4579a ffff38:6 ffb66c:8",
    "ffff6d:16 ffb66c:2345 bbe33d:78 a1467e:9",
    "ffff38:1279 5983b0:3 bbe33d:456 ff972f:8",
    "729fcf:124 ff972f:35 bbe33d:678",
    "ffff6d:123 a1467e:45 069a2e:678",
    "ffff6d:12 729fcf:345678 ffd428:9ab",
  ];
  assert.equal(steps.length,30);
  assert.equal(sections.length,expected.length);
  assert.equal(steps.flatMap(s=>s.topics).length,72);
  for (const [i,groups] of expected.entries()) {
    const actual = steps.filter(s=>s.section===i).map(s=>s.color.slice(1)+":"+s.topics.map(t=>t.number.toString(16)).join(""));
    assert.deepEqual(actual,groups.split(" "),sections[i].en);
  }
  const { Flight } = await vite.ssrLoadModule("/src/tour/flight.ts");
  const { default: views } = await vite.ssrLoadModule("/src/tour/views.json");
  const camera = new PerspectiveCamera(50,1.1);
  const flight = new Flight(false);
  flight.opening(camera);
  function retarget(pose,via) {
    const position = camera.position.clone(), rotation = camera.quaternion.clone(), lens = camera.fov;
    flight.flyTo(camera, pose,0,0,via);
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
    for (const [i,{pose,fa,en,via=[]}] of shots[id].entries()) {
      const frame = frameId(id,i);
      assert(fa && en && [...via,pose].every(p=>p.length===7 && p.every(Number.isFinite)),frame);
      retarget(pose,via);
      let n=0;
      while (!flight.advance(camera,1/30)) {
        assert(++n<1200 && Number.isFinite(camera.position.y+camera.fov),frame);
      }
      assert(flight.target.distanceTo(new Vector3(...pose.slice(3,6)))<1e-6,frame);
      assert(statSync("public/tour/"+frame+".webp").size>0,frame);
      assert(statSync("public/tour/en/"+frame+".webp").size>0,frame);
    }
  }
  console.log(Object.values(shots).flat().length,"subject views, entry and exit paths, images and topic coverage passed");
  assert.deepEqual(steps.map(s=>s.id),Object.keys(views));
  for (const step of steps) {
    assert.equal(views[step.id].length,7);
    assert(statSync("public/tour/"+step.id+".webp").size>0);
    for(const text of [sections[step.section],step.title,...step.topics.flatMap(t=>[t.title,t.detail])]) assert(text.en && text.fa,step.id);
    for(const id of step.devices) assert(registry.some(d=>d.id===id),id);
    const clips = clipsFor(step);
    assert.equal(clips.length,step.clips.length);
    for(const {title,rec,path} of clips) {
      assert(title.fa && title.en);
      assert(rec.duration>0 && rec.cues.every(c=>c.t<=rec.duration));
      for(const ext of [".webp",".mp4"]) assert(statSync("public"+path+ext).size>0,path);
    }
  }
  const cues = id => read("src/story/rec/fa/light/"+id+".json").cues;
  assert.equal(stateAt(cues("ghFilter"),3).reading,"3.12 · 2.50 · 0.62 bar");
  assert.equal(stateAt(cues("ghCool"),23).on["ghA.fan1"],true);
  assert.equal(stateAt(cues("ghCool"),4).on["ghA.fan1"],false);
  assert.equal(stateAt(cues("ghScreen"),4).level["ghA.screen"],.62);
  assert.equal(stateAt(cues("ghFert"),26).on["ghA.zone2"],true);
  assert.equal(stateAt(cues("ghFert"),33).on["ghA.zone2"],false);
  console.log("30 stops, 72 bilingual topics, PDF fills, device references, media and cue replay passed");
} finally { await vite.close(); }
