import * as THREE from "three";
import { vcyl } from "../kit/build";
import { box3, Parts, V } from "../kit/geo";
import type { Lamp } from "../kit/scene";
import type { SiteFinish } from "../kit/site";
import { farmClock } from "../kit/clock";
export class DeviceSet {
  p = new Parts<SiteFinish>();
  lamps: Lamp[] = [];
  lamp(at: THREE.Vector3) {
    this.lamps.push({ at: at.toArray(), color: "#30ff70", size: 0.008, on: () => (farmClock.t + at.x) % 3 < 0.45 });
  }
  /** The Climate Probe, hung by its top at (x, y, z): its black head over a stack of white vented plates (the shield keeps the sun off the sensor). */
  climateProbe(x: number, y: number, z: number) {
    for (let k = 0; k < 6; k++)
      this.p.add("white", new THREE.CylinderGeometry(0.06, 0.07, 0.014, 16).translate(x, y - 0.05 - k * 0.028, z));
    this.p.add("dark", vcyl(x, z, y - 0.04, y, 0.068, 16));
    this.p.add("dark", vcyl(x, z, y - 0.23, y - 0.04, 0.018, 8));
  }

  /** The Light Probe, sitting at (x, y, z): a white diffuser dome on a black body, looking up. */
  lightProbe(x: number, y: number, z: number) {
    this.p.add("dark", vcyl(x, z, y, y + 0.045, 0.05, 16));
    this.p.add(
      "white",
      new THREE.SphereGeometry(0.036, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 0.045, z),
    );
  }

  /** The Flow Probe, clamped round a pipe of radius r running along x, its head on top. */
  flowProbe(x: number, y: number, z: number, r: number) {
    this.p.add("dark", new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.2, 18).rotateZ(Math.PI / 2).translate(x, y, z));
    this.p.add("dark", box3(x - 0.06, x + 0.06, y + r + 0.03, y + r + 0.11, z - 0.05, z + 0.05));
    const led = V(x + 0.03, y + r + 0.07, z + 0.054);
    this.lamp(led);
  }

  /** The Tank Level Probe, looking straight down from (x, y, z). */
  tankProbe(x: number, y: number, z: number) {
    this.p.add("dark", vcyl(x, z, y - 0.09, y, 0.05, 14));
    this.p.add("dark", vcyl(x, z, y - 0.14, y - 0.09, 0.058, 14, 0.042));
  }

  /** The CO2 Probe, hung by its top at (x, y, z): a small black box with a vented grille on its face (facing yaw). */
  co2Probe(x: number, y: number, z: number, yaw = 0) {
    const m = new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw),
      V(1, 1, 1),
    );
    this.p.with(m, (q) => {
      q.add("dark", box3(-0.06, 0.06, -0.17, -0.01, -0.035, 0.035));
      for (let k = 0; k < 5; k++)
        q.add("frame", box3(-0.045, 0.045, -0.15 + k * 0.025, -0.14 + k * 0.025, 0.035, 0.039));
      q.add("dark", vcyl(0, 0, -0.01, 0, 0.012, 6));
    });
    const led = V(0.04, -0.16, 0.04).applyMatrix4(m);
    this.lamp(led);
  }

  /** The Pressure Probe, screwed into a pipe's top at (x, y, z): a short black transmitter on a stem. */
  pressureProbe(x: number, y: number, z: number) {
    this.p.add("galv", vcyl(x, z, y, y + 0.06, 0.012, 8));
    this.p.add("dark", vcyl(x, z, y + 0.06, y + 0.2, 0.03, 12));
    this.p.add("frame", vcyl(x, z, y + 0.2, y + 0.23, 0.033, 12));
    const led = V(x, y + 0.15, z + 0.031);
    this.lamp(led);
  }

  /** The Soil Moisture Probe at (x, z) on ground g: its tube down to `depth`, its black head and gauge a hand above the soil. */
  soilProbe(x: number, z: number, g: number, depth = 0.6) {
    this.p.add("white", vcyl(x, z, g - depth, g + 0.25, 0.012, 8));
    this.p.add("dark", vcyl(x, z, g + 0.25, g + 0.36, 0.028, 12));
    this.p.add("frame", vcyl(x, z, g + 0.36, g + 0.38, 0.03, 12));
    const led = V(x, g + 0.32, z + 0.029);
    this.lamp(led);
  }
}
