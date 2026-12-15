import { storyOn, widgetReading } from "../story/now";
import { instruments } from "../tour/instruments";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { building, hoop, rail, slabM, vcyl, type SP } from "../kit/build";
import { farmClock } from "../kit/clock";
import { booster, hubShift as H, pumpPad, reservoir, well } from "./layout";
import { box3, Parts, tube, V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";

// The estate's farm well, in the water hub on the main road (laid out where it first stood, in
// Field B's old corner, plus the hub's shift, H). Over the borehole a vertical-turbine
// pump: its hollow-shaft motor under a rain cap on the discharge head. The 250 mm discharge runs
// east through a check valve (with its vacuum relief and drain), a butterfly valve, an
// electromagnetic flow meter with its live display (the well's yield) and the pressure gauge
// and transducer, then climbs the reservoir's berm and pours into it (see WaterHub). The
// control panel stands on its own frame under a sun hood (the VFD inside; run, auto and fault
// lamps on the door): the natural place for the farm's own controller later. A small block
// pump house keeps the spares.

const PY = 0.95; // discharge centre-line height
const R = 0.14;
const g0 = () => groundAt((pumpPad.x0 + pumpPad.x1) / 2, (pumpPad.z0 + pumpPad.z1) / 2);
const WELL = well;
export const PANEL = { x: 357.5 + H.x, z: 124.5 + H.z };


function flange(p: SP, x: number, y: number, z: number) {
  p.add("galvDark", new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.06, 16).rotateZ(Math.PI / 2).translate(x, y, z));
}

function build() {
  const p = new Parts<SiteFinish>();
  const g = g0();
  const { x: wx, z: wz } = WELL;
  p.add("concrete", slabM(355 + H.x, 370 + H.x, g - 0.3, g + 0.15, 114.5 + H.z, 127.5 + H.z));
  p.add("concrete", slabM(349 + H.x, 355 + H.x, g - 0.3, g + 0.15, 125.5 + H.z, 130.6 + H.z)); // the pump house's floor
  const y = g + 0.15;
  // the pump: base plate, discharge head, motor with its cooling fins and rain cap
  p.add("galvDark", slabM(wx - 0.7, wx + 0.7, y, y + 0.12, wz - 0.7, wz + 0.7));
  p.add("blue", vcyl(wx, wz, y + 0.12, y + 1.25, 0.36, 20));
  p.add("blue", vcyl(wx, wz, y + 1.25, y + 1.4, 0.55, 20));
  p.add("blue", vcyl(wx, wz, y + 1.4, y + 2.6, 0.45, 24));
  for (let h = y + 1.5; h < y + 2.5; h += 0.12) p.add("blue", hoop(wx, wz, h, 0.47, 0.04, 24));
  p.add("galvDark", vcyl(wx, wz, y + 2.6, y + 2.85, 0.5, 20, 0.3)); // rain cap
  p.add("white", box3(wx - 0.15, wx + 0.15, y + 1.8, y + 2.0, wz + 0.45, wz + 0.47)); // nameplate
  p.add("dark", tube(V(wx, y + 1.0, wz - 0.36), V(wx, y + 1.0, wz - 0.9), 0.05, 8)); // sounding tube
  // the discharge train along x
  const run = (x0: number, x1: number) => p.add("galv", tube(V(x0, y + PY - 0.15, wz), V(x1, y + PY - 0.15, wz), R, 16));
  const cy = y + PY - 0.15;
  run(wx + 0.3, wx + 1.4);
  flange(p, wx + 1.4, cy, wz);
  // check valve body with the vacuum relief on top and the low-pressure drain below
  p.add("blue", tube(V(wx + 1.4, cy, wz), V(wx + 2.4, cy, wz), R + 0.07, 16));
  p.add("blue", vcyl(wx + 1.9, wz, cy, cy + 0.4, 0.12, 12));
  p.add("galv", vcyl(wx + 1.9, wz, cy + 0.4, cy + 0.6, 0.06, 10));
  p.add("galv", tube(V(wx + 2.1, cy - 0.15, wz), V(wx + 2.1, cy - 0.55, wz), 0.03, 8));
  flange(p, wx + 2.4, cy, wz);
  run(wx + 2.4, wx + 3.5);
  flange(p, wx + 3.5, cy, wz);
  // butterfly valve and its handwheel
  p.add("dark", tube(V(wx + 3.5, cy, wz), V(wx + 3.8, cy, wz), R + 0.05, 16));
  p.add("galvDark", vcyl(wx + 3.65, wz, cy, cy + 0.55, 0.03, 8));
  p.add("red", new THREE.TorusGeometry(0.16, 0.022, 6, 16).rotateX(Math.PI / 2).translate(wx + 3.65, cy + 0.56, wz));
  flange(p, wx + 3.8, cy, wz);
  run(wx + 3.8, wx + 4.6);
  // the electromagnetic flow meter: its spool and the transmitter on top (the display is live, below)
  flange(p, wx + 4.6, cy, wz);
  p.add("blue", tube(V(wx + 4.6, cy, wz), V(wx + 5.5, cy, wz), R + 0.06, 16));
  flange(p, wx + 5.5, cy, wz);
  p.add("galvDark", vcyl(wx + 5.05, wz, cy + R + 0.05, cy + 0.45, 0.06, 10));
  p.add("white", box3(wx + 4.85, wx + 5.25, cy + 0.45, cy + 0.75, wz - 0.15, wz + 0.15));
  run(wx + 5.5, wx + 8.6);
  // pressure gauge and transducer
  p.add("galv", vcyl(wx + 6.1, wz, cy, cy + 0.45, 0.02, 6));
  p.add("white", new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16).rotateX(Math.PI / 2).translate(wx + 6.1, cy + 0.52, wz + 0.02));
  p.add("dark", vcyl(wx + 6.5, wz, cy, cy + 0.35, 0.03, 8));
  // Tee upstream of the pond valve. Only the irrigation branch connects to the booster.
  const tee = wx + 8.6, suctionZ = booster.z + 2.5;
  p.add("galv", tube(V(tee, cy, wz), V(tee, y + 0.9, suctionZ), R, 16));
  flange(p, tee + 0.85, cy, wz);
  flange(p, tee + 1.25, cy, wz);
  p.add("blue", vcyl(tee + 1.05, wz, cy, cy + 0.42, 0.12));
  p.add("teal", box3(tee + 0.81, tee + 1.29, cy + 0.4, cy + 0.73, wz - 0.16, wz + 0.16));
  p.add("dark", tube(V(tee + 1.05, cy + 0.52, wz + 0.16), V(tee + 1.05, y, wz + 0.34), 0.02));
  // up the berm, over the crest, and down to pour into the pond
  const rx = reservoir.x0, top = y + reservoir.crest + 0.18;
  run(wx + 8.6, rx - 4.6);
  p.add("galv", tube(V(rx - 4.6, cy, wz), V(rx - 1.4, top, wz), R, 16));
  p.add("galv", tube(V(rx - 1.4, top, wz), V(rx + 0.9, top, wz), R, 16));
  p.add("galv", new THREE.TorusGeometry(0.35, R, 8, 12, Math.PI / 2).rotateX(Math.PI / 2).rotateY(Math.PI).translate(rx + 0.9, top - 0.35, wz));
  p.add("galvDark", tube(V(rx + 1.25, top - 0.35, wz), V(rx + 1.25, top - 0.55, wz), R + 0.03, 16));
  for (const dx of [-3.2, -0.6]) p.add("concrete", slabM(rx + dx - 0.25, rx + dx + 0.25, y, y + 0.35 + Math.max(0, (dx + 4.6) / 3.2) * (top - cy), wz - 0.3, wz + 0.3));
  // pipe saddles
  for (const dx of [0.9, 3.1, 6.8]) p.add("concrete", slabM(wx + dx - 0.15, wx + dx + 0.15, y, cy - R, wz - 0.25, wz + 0.25));

  // the control panel on its frame, under a sun hood, its conduit to the motor
  const { x: px, z: pz } = PANEL;
  for (const dx of [-1.0, 1.0]) p.add("galv", tube(V(px + dx, y, pz), V(px + dx, y + 2.9, pz), 0.05, 8));
  p.add("galv", tube(V(px - 1.1, y + 0.5, pz), V(px + 1.1, y + 0.5, pz), 0.04, 6));
  p.add("white", box3(px - 0.85, px + 0.85, y + 0.55, y + 2.45, pz + 0.06, pz + 0.56));
  p.add("dark", box3(px - 0.02, px + 0.02, y + 0.6, y + 2.4, pz + 0.565, pz + 0.575)); // door seam
  p.add("dark", box3(px - 0.6, px - 0.25, y + 1.75, y + 2.05, pz + 0.565, pz + 0.58)); // HMI
  p.add("red", box3(px + 0.55, px + 0.7, y + 1.4, y + 1.6, pz + 0.565, pz + 0.62)); // isolator handle
  const hood = new THREE.BoxGeometry(2.4, 0.05, 1.3).rotateX(0.25).translate(px, y + 2.85, pz + 0.3);
  p.add("galv", hood);
  p.add("dark", tube(V(px, y + 0.55, pz + 0.3), V(px, y + 0.05, pz + 0.3), 0.05, 8));
  p.add("dark", tube(V(px, y + 0.05, pz + 0.3), V(wx, y + 0.05, wz + 0.6), 0.05, 8));
  p.add("dark", tube(V(wx, y + 0.05, wz + 0.6), V(wx, y + 1.6, wz + 0.48), 0.04, 8));
  p.add("dark", tube(V(px - 0.9, y + 2.3, pz + 0.3), V(351.6 + H.x, y + 2.3, 107.6 + H.z), 0.04, 6)); // overhead feed to the pole

  // the pump house: block walls, a steel door, a vent, a window
  building(p, 349.5 + H.x, 354.5 + H.x, 126 + H.z, 130 + H.z, y, 2.7, 0.6);
  p.add("galvDark", box3(350.5 + H.x, 351.5 + H.x, y, y + 2.1, 130.0 + H.z, 130.06 + H.z));
  p.add("glass", box3(352.4 + H.x, 353.6 + H.x, y + 1.3, y + 2.0, 130.0 + H.z, 130.05 + H.z));
  p.add("galvDark", box3(354.5 + H.x, 354.56 + H.x, y + 1.6, y + 2.2, 127.2 + H.z, 128.2 + H.z));

  // a rail round the well head
  rail(p, [V(wx - 1.2, y, wz - 1.2), V(wx + 1.0, y, wz - 1.2)], 1.0);
  return p.build();
}

/** The flow meter's display: flow now and the running total, lit. */
function displayCanvas() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  return c;
}

export function PumpStation() {
  const parts = useMemo(build, []);
  const sm = siteMaterials();
  const canvas = useMemo(displayCanvas, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [canvas]);
  const last = useRef<number | string[]>(NaN);
  const g = g0() + 0.15;
  useEffect(() => refreshShadows(), []);

  const runLamp = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    // the platform story may hold the well pump off until its recording switches it on
    const on = storyOn("water.pump") ?? true;
    if (runLamp.current) runLamp.current.emissiveIntensity = on ? 2.2 : 0.05;
    // update the display once a farm second: about 190 m³/h, the total counting up
    const sample = widgetReading("well");
    const s = sample ?? (Math.floor(farmClock.t) * 2 + (on ? 1 : 0));
    if (s === last.current) return;
    last.current = s;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#0e1a14";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#8ef0b8";
    ctx.font = "bold 44px monospace";
    const [flow, total] = sample ?? instruments.well.read(farmClock.t, Number(on));
    ctx.fillText(flow.split(" ")[0], 14, 56);
    ctx.font = "22px monospace";
    ctx.fillText("m³/h", 186, 56);
    ctx.fillText("Σ "+total, 14, 104);
    tex.needsUpdate = true;
  });

  return (
    <group name="pump-station">
      {[...parts].map(([k, geo]) => (
        <mesh key={k} geometry={geo} material={sm[k]} castShadow receiveShadow />
      ))}
      {/* the flow meter's display, and the panel's run (lit), auto (lit) and fault lamps */}
      <mesh position={[WELL.x + 5.05, g + PY - 0.15 + 0.6, WELL.z + 0.155]}>
        <planeGeometry args={[0.34, 0.17]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {[["#3dff7a", 1], ["#ffb020", 1], ["#ff3030", 0]].map(([c, on], i) => (
        <mesh key={i} position={[PANEL.x + 0.15 + i * 0.16, g + 2.2, PANEL.z + 0.58]}>
          <sphereGeometry args={[0.035, 10, 8]} />
          <meshStandardMaterial ref={i === 0 ? runLamp : undefined} color={c as string} emissive={c as string} emissiveIntensity={on ? 2.2 : 0.05} />
        </mesh>
      ))}
    </group>
  );
}
