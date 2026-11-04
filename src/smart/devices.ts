import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { farmClock } from "../kit/clock";
import { hoop, vcyl } from "../kit/build";
import { box3, Parts, tube, V } from "../kit/geo";
import type { Lamp } from "../kit/scene";
import { paintedTexture } from "../kit/signs";
import type { SiteFinish } from "../kit/site";

// The SANAW line-up as it stands on the farm: black weatherproof boxes with a name plate and a
// status lamp, each a product on the public website (src/content/devices.ts in the main site) and
// nothing else. No part of them says how they work inside. A module is wired to its station's bus
// and a probe to its Sensor Hub by real cables (`wire`), and the platform story's packets run
// along exactly those cables. All of it is small and only drawn close up.

export type Kind = "gateway" | "station" | "cellular" | "solar" | "relay" | "drive" | "hub";

/** Width, height and depth of each box, and the name on its plate. */
const SPEC: Record<Kind, { size: [number, number, number]; name: string }> = {
  gateway: { size: [0.46, 0.34, 0.12], name: "Gateway" },
  station: { size: [0.5, 0.7, 0.2], name: "Field Station" },
  cellular: { size: [0.5, 0.7, 0.2], name: "Cellular Station" },
  solar: { size: [0.4, 0.5, 0.16], name: "Solar Power Unit" },
  relay: { size: [0.22, 0.3, 0.1], name: "Relay Controller" },
  drive: { size: [0.22, 0.3, 0.1], name: "Variable Drive Controller" },
  hub: { size: [0.22, 0.3, 0.1], name: "Sensor Hub" },
};
const KINDS = Object.keys(SPEC) as Kind[];

const ROW_W = 512, ROW_H = 128;

let plates: THREE.Texture | null = null;
/** One texture with every device's plate, a row each. */
export function plateTexture() {
  plates ??= paintedTexture(ROW_W, ROW_H * KINDS.length, (c) => {
    const g = c.getContext("2d")!;
    KINDS.forEach((k, i) => {
      const y = i * ROW_H;
      g.fillStyle = "#16181a";
      g.fillRect(0, y, ROW_W, ROW_H);
      g.fillStyle = BRAND;
      g.textAlign = "left";
      g.font = "bold 60px Inter, sans-serif";
      g.fillText("SANAW", 18, y + 58);
      g.fillStyle = "#c9cfd2";
      g.font = "600 34px Inter, sans-serif";
      g.fillText(SPEC[k].name, 18, y + 106, ROW_W - 36);
    });
  });
  return plates;
}

/** The brand's green, on the plates. */
const BRAND = "#2ec84a";
const LED = "#30ff70";
let nextBlink = 0;
/** A status lamp that blinks every few seconds, each one at its own moment. */
const blinking = (): Lamp["on"] => {
  const at = (nextBlink++ * 1.7) % 6;
  return () => (farmClock.t + at) % 6 < 0.5;
};

/**
 * What stands in one place: its boxes and probes merged, their plates and their lamps. A box is
 * placed by the middle of its back: x, y, z on the surface it is fixed to, facing along `yaw`
 * (0 faces +z, the hero camera; π/2 faces +x).
 */
export class DeviceSet {
  p = new Parts<SiteFinish>();
  plates: THREE.BufferGeometry[] = [];
  lamps: Lamp[] = [];
  /** Named devices (the platform story's ids) and the point their tag hangs from: the top of the box's face. */
  anchors = new Map<string, THREE.Vector3>();
  /** Each named box's status lamp, which the story flashes as packets come and go. */
  leds = new Map<string, THREE.Vector3>();
  /** Each named box's cable glands: where its cables leave it. */
  glands = new Map<string, THREE.Vector3>();
  /** The cable each link really runs along, child to parent (the story's routes): see `wire`. */
  cables = new Map<string, THREE.Vector3[]>();

  mount(kind: Kind, x: number, y: number, z: number, yaw = 0, id?: string) {
    const [w, h, d] = SPEC[kind].size;
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
    if (id) this.anchors.set(id, V(0, h / 2, d).applyMatrix4(m));
    const band = h * 0.13;
    this.p.with(m, (q) => {
      // the body and its lid, a hair proud of it, so the seam catches the light
      q.add("dark", box3(-w / 2, w / 2, -h / 2, h / 2, 0, d * 0.82));
      q.add("dark", box3(-w / 2 + 0.006, w / 2 - 0.006, -h / 2 + 0.006, h / 2 - 0.006, d * 0.82, d));
      q.add("frame", box3(-w / 2 - 0.004, w / 2 + 0.004, -h / 2 - 0.004, h / 2 + 0.004, d * 0.8, d * 0.84));
      // the lid's latch, and the cable glands underneath
      q.add("galvDark", box3(w / 2 - 0.035, w / 2 - 0.02, -0.05, 0.05, d, d + 0.008));
      for (const dx of [-w * 0.2, w * 0.2]) q.add("galvDark", vcyl(dx, d / 2, -h / 2 - 0.03, -h / 2, 0.014, 6));
      if (kind === "cellular") q.add("dark", vcyl(w / 2 - 0.06, d / 2, h / 2, h / 2 + 0.3, 0.01, 6));
    });
    if (id) this.glands.set(id, V(0, -h / 2 - 0.03, d / 2).applyMatrix4(m));
    // the plate, under the band
    const pw = w * 0.84, ph = pw / 4, row = KINDS.indexOf(kind), n = KINDS.length;
    const plate = new THREE.PlaneGeometry(pw, ph).translate(0, h / 2 - band - ph / 2 - 0.012, d + 0.002);
    const uv = plate.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / n);
    this.plates.push(plate.applyMatrix4(m));
    // the lamp: bottom right of the lid
    const led = V(w / 2 - 0.03, -h / 2 + 0.03, d + 0.004).applyMatrix4(m);
    this.lamp(led);
    if (id) this.leds.set(id, led);
  }

  /**
   * A cable from a device to the next one toward the gateway, along `pts` (from the child's end),
   * drawn as a thin black cable; the story's packets for that link run along exactly these points.
   */
  wire(child: string, pts: THREE.Vector3[], r = 0.007) {
    this.cable(pts, r);
    this.cables.set(child, pts.map((q) => q.clone()));
  }

  /** A black cable along points, with nothing recorded (a stretch another link's route shares). */
  cable(pts: THREE.Vector3[], r = 0.007) {
    for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(pts[i - 1]) > 0.002) this.p.add("dark", tube(pts[i - 1], pts[i], r, 4));
  }

  /** A box strapped to a wooden pole at height y above its foot, with its conduit up to the service drop. */
  onPole(kind: Kind, foot: THREE.Vector3, yaw = 0, id?: string) {
    const ox = Math.sin(yaw), oz = Math.cos(yaw), r = 0.15, y = foot.y + 1.4;
    const [, h, d] = SPEC[kind].size;
    this.mount(kind, foot.x + ox * r, y, foot.z + oz * r, yaw, id);
    for (const k of [-0.2, 0.2]) this.p.add("galvDark", hoop(foot.x, foot.z, y + k, r + 0.006, 0.025, 12));
    const cx = foot.x + ox * (r + d / 2), cz = foot.z + oz * (r + d / 2);
    this.p.add("dark", tube(V(cx, y + h / 2, cz), V(foot.x + ox * (r + 0.02), foot.y + 6.2, foot.z + oz * (r + 0.02)), 0.012, 5));
  }

  lamp(at: THREE.Vector3) {
    this.lamps.push({ at: [at.x, at.y, at.z], color: LED, on: blinking(), size: 0.008 });
  }

  /** The Climate Probe, hung by its top at (x, y, z): its black head over a stack of white vented plates (the shield keeps the sun off the sensor). */
  climateProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y - 0.2, z));
    for (let k = 0; k < 6; k++) this.p.add("white", new THREE.CylinderGeometry(0.06, 0.07, 0.014, 16).translate(x, y - 0.05 - k * 0.028, z));
    this.p.add("dark", vcyl(x, z, y - 0.04, y, 0.068, 16));
    this.p.add("dark", vcyl(x, z, y - 0.23, y - 0.04, 0.018, 8));
  }

  /** The Light Probe, sitting at (x, y, z): a white diffuser dome on a black body, looking up. */
  lightProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y + 0.08, z));
    this.p.add("dark", vcyl(x, z, y, y + 0.045, 0.05, 16));
    this.p.add("white", new THREE.SphereGeometry(0.036, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 0.045, z));
  }

  /** The Flow Probe, clamped round a pipe of radius r running along x, its head on top. */
  flowProbe(x: number, y: number, z: number, r: number, id?: string) {
    this.p.add("dark", new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.2, 18).rotateZ(Math.PI / 2).translate(x, y, z));
    this.p.add("dark", box3(x - 0.06, x + 0.06, y + r + 0.03, y + r + 0.11, z - 0.05, z + 0.05));
    const led = V(x + 0.03, y + r + 0.07, z + 0.054);
    this.lamp(led);
    if (id) {
      this.anchors.set(id, V(x, y + r + 0.11, z));
      this.leds.set(id, led);
    }
  }

  /** The Tank Level Probe, looking straight down from (x, y, z). */
  tankProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y, z));
    this.p.add("dark", vcyl(x, z, y - 0.09, y, 0.05, 14));
    this.p.add("dark", vcyl(x, z, y - 0.14, y - 0.09, 0.058, 14, 0.042));
  }

  /** Everything merged, the small paint sharing one mesh. */
  platesGeometry() {
    return this.plates.length ? mergeGeometries(this.plates) : null;
  }
}
