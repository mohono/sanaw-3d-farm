import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import views from "./views.json";

const { clamp, lerp, smoothstep, degToRad, radToDeg } = MathUtils;
const up = new Vector3(0, 1, 0);
const overviewFov = (aspect: number) => clamp(radToDeg(2 * Math.atan(0.68 / aspect)), views.overview[6], 80);

// Approach the greenhouse equipment through the open aisle between the stock
// tanks. The opaque roof covers z=58..67, the canopy runs out to z=73.
const entrance = [54.6, 2.7, 74, 54.6, 1.65, 60, 55];
const inside = (p: Vector3) => p.x > 46 && p.x < 64 && p.z > 58 && p.z < 73 && p.y < 3.9;

/** A single continuous camera track. Retargeting samples the displayed lens and
 * direction, including any unfinished move, instead of the previous waypoint. */
export class Flight {
  readonly target = new Vector3();
  private readonly start = new Vector3();
  private readonly end = new Vector3();
  private readonly offset = new Vector3();
  private readonly direction = new Vector3();
  private yaw = 0;
  private turn = 0;
  private pitch = 0;
  private tilt = 0;
  private fov = 0;
  private range = 0;
  private bearing = 0;
  private descent = 0;
  private aisle = false;
  private path: number[][] = [];
  private entered: number[][] = [];
  private exits = 0;
  private indoor = false;
  private lift = 0;
  private cabinetPan = false;
  private elapsed = 0;
  private duration = 0;
  private budget?: number;
  private minWidth = 0;
  private pose = views.overview;

  constructor(private readonly reduced: boolean) {}

  // Cold loads open above the estate. Starting from exploration keeps its camera.
  opening(camera: PerspectiveCamera) {
    this.target.fromArray(views.overview, 3);
    camera.position.fromArray(views.overview).sub(this.target).multiplyScalar(1.16).add(this.target);
    camera.position.x += 90;
    camera.lookAt(this.target);
    camera.fov = overviewFov(camera.aspect) + 5;
    camera.updateProjectionMatrix();
  }

  flyTo(camera: PerspectiveCamera, pose: number[], dx = 0, dz = 0, via: number[][] = [], minWidth = 0, cabinetPan = false, seconds?: number) {
    this.budget = seconds;
    this.cabinetPan = cabinetPan;
    this.minWidth = minWidth;
    const route = inside(this.end.fromArray(pose)) ? [entrance] : via;
    // Retrace only the doors we actually passed. Two subjects sharing a room
    // can move directly between them without a trip back to the outside.
    if (!this.entered.length && inside(camera.position)) this.entered = [entrance];
    let shared = 0;
    while (shared < route.length && route[shared] === this.entered[shared]) shared++;
    const out = this.entered.slice(shared).reverse();
    this.exits = out.length;
    this.path = [...out,...route.slice(shared),pose];
    if (seconds === 0) {
      // Cut directly to the fan. Keep the door waypoints for the next exit.
      this.entered = [...route];
      this.exits = 0;
      this.path = [pose];
    }
    this.startLeg(camera, dx, dz);
  }

  private startLeg(camera: PerspectiveCamera, dx: number, dz: number) {
    const pose = this.pose = this.path.shift()!;
    this.indoor = this.entered.length > 0;
    this.start.copy(camera.position);
    this.fov = camera.fov;
    const dir = camera.getWorldDirection(this.direction);
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = Math.asin(clamp(dir.y, -1, 1));
    this.range = Math.max(2, this.start.distanceTo(this.target));

    // The offset is camera-to-subject, independent of a tracked machine's location.
    this.offset.fromArray(pose, 3).sub(this.end.fromArray(pose));
    const angle = Math.atan2(this.offset.x, this.offset.z) - this.yaw;
    this.turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    this.tilt = Math.asin(this.offset.y / this.offset.length());
    if (!this.path.length) {
      this.end.x += dx;
      this.end.z += dz;
    }
    const distance = this.start.distanceTo(this.end);
    const across = Math.hypot(this.start.x - this.end.x, this.start.z - this.end.z);
    this.aisle = (inside(this.start) || inside(this.end)) && across < 14;
    this.lift = this.reduced || this.indoor || this.aisle ? 0 : clamp((across - 5) * .32, 0, 130) *
      (1 - smoothstep(Math.max(this.start.y, this.end.y), 180, 550));
    // Pull back along the greenhouse facade before closing in on the next cabinet.
    if (this.cabinetPan) this.lift = Math.min(2, this.lift);
    this.bearing = Math.atan2(this.end.x - this.start.x, this.end.z - this.start.z);
    this.descent = this.reduced ? 0 : smoothstep(this.start.y - this.end.y, 40, 260);
    this.duration = clamp(1.9 + .18 * Math.sqrt(distance) + .32 * Math.abs(this.turn), 2.2, 6.8);
    if (this.aisle && (this.path.length || !inside(this.start))) this.duration = 1.85;
    if (this.reduced) this.duration = .55;
    if (this.budget !== undefined) {
      // Reserve most of a multi-leg approach for the outdoor flight.
      const weight = distance > 100 ? 4 : 1;
      const span = this.budget * weight / (weight + this.path.length);
      this.budget -= span;
      this.duration = this.reduced ? Math.min(.55,span) : span;
    }
    this.elapsed = 0;
  }

  advance(camera: PerspectiveCamera, dt: number, dx = 0, dz = 0) {
    // A shader compile, sleeping tab or slow GPU must never eat an entire flight.
    this.elapsed += clamp(dt, 0, this.budget === undefined ? .08 : .2);
    const t = this.duration === 0 ? 1 : smoothstep(this.elapsed, 0, this.duration);
    const arc = 4 * t * (1 - t);
    const pose = this.pose;
    const overview = pose === views.overview;
    const hold = this.reduced || this.path.length ? 0 : Math.max(0, this.elapsed - this.duration);
    const drift = smoothstep(hold, 0, 2);
    const orbit = Math.sin(hold * .23) * drift * (overview ? .045 : .095);
    const zoom = (1 - Math.cos(hold * .28)) * .5;
    const push = overview || this.reduced || this.path.length ? 0 : .045 + .035 * zoom;

    this.end.fromArray(pose, 3);
    if (!this.path.length) {
      this.end.x += dx;
      this.end.z += dz;
    }
    this.direction.copy(this.offset).applyAxisAngle(up, orbit);
    this.end.addScaledVector(this.direction, push - 1);

    // Spend more time close to the ground, where a metre fills more of the frame.
    const a = lerp(t, MathUtils.smootherstep(t, 0, 1), smoothstep(this.start.distanceTo(this.end), 15, 250) * .75);
    camera.position.lerpVectors(this.start, this.end, a);
    camera.position.y += this.lift * 4 * a * (1 - a);
    if (this.cabinetPan && !this.reduced) camera.position.z += 8 * arc;
    if (this.aisle && (pose === entrance || this.start.z >= 73)) {
      // Centre on the aisle before backing out, and clear the tanks before turning in.
      const lane = pose === entrance ? smoothstep(a, 0, .4) : smoothstep(a, .6, 1);
      camera.position.x = lerp(this.start.x, this.end.x, lane);
    }

    // Interpolate heading separately from position to avoid rolling or flipping
    // over a look-at point when crossing the farm in the opposite direction.
    const heading = this.yaw + this.turn * t + orbit;
    const dip = Math.max(smoothstep(this.lift, 0, 38), this.descent) * arc;
    const yaw = heading + Math.sin(this.bearing - heading) * dip * .7;
    const pitch = lerp(lerp(this.pitch, this.tilt, t), degToRad(-55), dip);
    const range = lerp(this.range, this.offset.length() * (1 - push), a) + this.lift * arc;
    this.direction.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.target.copy(camera.position).addScaledVector(this.direction, range);
    camera.lookAt(this.target);
    let lens = overview ? overviewFov(camera.aspect) : pose[6] - (this.reduced ? 0 : 2 + zoom * 1.5);
    if (this.minWidth && !this.path.length) {
      const halfWidth = this.offset.length() * (1 - push) * camera.aspect;
      lens = Math.max(lens, radToDeg(2 * Math.atan(this.minWidth / (2 * halfWidth))));
    }
    camera.fov = lerp(this.fov, lens, t) + 6 * dip * (1 - this.descent);
    if (t === 1 && this.path.length) {
      if (this.exits > 0) { this.entered.pop(); this.exits--; }
      else this.entered.push(pose);
      this.startLeg(camera, dx, dz);
      return false;
    }
    return t === 1;
  }
}
