import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { farmClock } from "../kit/clock";
import { hoop, vcyl } from "../kit/build";
import { box3, Parts, tube, V } from "../kit/geo";
import type { Lamp } from "../kit/scene";
import { paintedTexture, TEAL } from "../kit/signs";
import type { SiteFinish } from "../kit/site";

// The SANAW line-up as it stands on the farm: white weatherproof boxes with the teal band and a
// name plate, each a product on the public website (src/content/devices.ts in the main site) and
// nothing else. No part of them says how they work inside. All of it is small and only drawn close up.

export type Kind = "gateway" | "station" | "cellular" | "solar" | "relay" | "drive" | "hub";

/** Width, height and depth of each box, and the name on its plate. */
const SPEC: Record<Kind, { size: [number, number, number]; name: string }> = {
  gateway: { size: [0.46, 0.34, 0.12], name: "Gateway" },
  station: { size: [0.5, 0.7, 0.2], name: "Field Station" },
  cellular: { size: [0.5, 0.7, 0.2], name: "Cellular Station" },
  solar: { size: [0.4, 0.5, 0.16], name: "Solar Power Unit" },
  relay: { size: [0.2, 0.26, 0.09], name: "Relay Controller" },
  drive: { size: [0.2, 0.26, 0.09], name: "Variable Drive Controller" },
  hub: { size: [0.2, 0.26, 0.09], name: "Sensor Hub" },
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
      g.fillStyle = "#f2f1ec";
      g.fillRect(0, y, ROW_W, ROW_H);
      g.fillStyle = TEAL;
      g.textAlign = "left";
      g.font = "bold 60px Inter, sans-serif";
      g.fillText("SANAW", 18, y + 58);
      g.fillStyle = "#23282a";
      g.font = "600 34px Inter, sans-serif";
      g.fillText(SPEC[k].name, 18, y + 106, ROW_W - 36);
    });
  });
  return plates;
}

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

  mount(kind: Kind, x: number, y: number, z: number, yaw = 0, id?: string) {
    const [w, h, d] = SPEC[kind].size;
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
    if (id) this.anchors.set(id, V(0, h / 2, d).applyMatrix4(m));
    const band = h * 0.13;
    this.p.with(m, (q) => {
      q.add("white", box3(-w / 2, w / 2, -h / 2, h / 2 - band, 0, d));
      q.add("teal", box3(-w / 2, w / 2, h / 2 - band, h / 2, 0, d));
      // the door's latch, and the cable glands underneath
      q.add("dark", box3(w / 2 - 0.035, w / 2 - 0.02, -0.05, 0.05, d, d + 0.008));
      for (const dx of [-w * 0.2, w * 0.2]) q.add("dark", vcyl(dx, d / 2, -h / 2 - 0.03, -h / 2, 0.014, 6));
      if (kind === "cellular") q.add("dark", vcyl(w / 2 - 0.06, d / 2, h / 2, h / 2 + 0.3, 0.01, 6));
    });
    // the plate, under the band
    const pw = w * 0.84, ph = pw / 4, row = KINDS.indexOf(kind), n = KINDS.length;
    const plate = new THREE.PlaneGeometry(pw, ph).translate(0, h / 2 - band - ph / 2 - 0.012, d + 0.002);
    const uv = plate.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / n);
    this.plates.push(plate.applyMatrix4(m));
    // the lamp: top right, under the band
    this.lamp(V(w / 2 - 0.03, -h / 2 + 0.03, d + 0.004).applyMatrix4(m));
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

  /** The Climate Probe, hung by its top at (x, y, z): a little stack of vented plates under a teal cap. */
  climateProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y - 0.15, z));
    for (let k = 0; k < 5; k++) this.p.add("white", new THREE.CylinderGeometry(0.045, 0.052, 0.012, 14).translate(x, y - 0.03 - k * 0.024, z));
    this.p.add("teal", vcyl(x, z, y - 0.022, y, 0.05, 14));
  }

  /** The Light Probe, sitting at (x, y, z): a white dome on a teal base, looking up. */
  lightProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y + 0.06, z));
    this.p.add("teal", vcyl(x, z, y, y + 0.03, 0.035, 14));
    this.p.add("white", new THREE.SphereGeometry(0.028, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 0.03, z));
  }

  /** The Flow Probe, clamped round a pipe of radius r running along x, its head on top. */
  flowProbe(x: number, y: number, z: number, r: number, id?: string) {
    this.p.add("teal", new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.2, 18).rotateZ(Math.PI / 2).translate(x, y, z));
    this.p.add("white", box3(x - 0.06, x + 0.06, y + r + 0.03, y + r + 0.11, z - 0.05, z + 0.05));
    this.lamp(V(x + 0.03, y + r + 0.07, z + 0.054));
    if (id) this.anchors.set(id, V(x, y + r + 0.11, z));
  }

  /** The Tank Level Probe, looking straight down from (x, y, z). */
  tankProbe(x: number, y: number, z: number, id?: string) {
    if (id) this.anchors.set(id, V(x, y, z));
    this.p.add("teal", vcyl(x, z, y - 0.09, y, 0.05, 14));
    this.p.add("white", vcyl(x, z, y - 0.14, y - 0.09, 0.058, 14, 0.042));
  }

  /** Everything merged, the small paint sharing one mesh. */
  platesGeometry() {
    return this.plates.length ? mergeGeometries(this.plates) : null;
  }
}
