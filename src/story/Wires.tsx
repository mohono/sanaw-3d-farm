import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { DeviceId } from "./cues";
import { anchorOf, PARENT, route, upPath } from "./network";
import { story } from "./now";
import { packetsAt, type PacketKind } from "./traffic";
import type { Moment } from "./moments";

// The network drawn on the farm while a moment plays: each link as a faint line along the way its
// cable really runs, and the packets on it as small glowing beads in the main site's colours (dark
// theme): readings blue, commands amber, health checks violet, alarms red.

const COLOR: Record<PacketKind, THREE.Color> = {
  data: new THREE.Color("#38bdf8"),
  cmd: new THREE.Color("#fbbf24"),
  health: new THREE.Color("#c084fc"),
  alarm: new THREE.Color("#f87171"),
};
/** Beads are drawn brighter than white so the bloom picks them up. */
const GLOW = 3.2;
/** A bead and its two fading followers. */
const TRAIL = [0, 0.018, 0.036];
const MAX = 96 * TRAIL.length;

const LINE = new THREE.Color("#c8f7ee");
const LINE_DOWN = new THREE.Color("#7b8794");

/** A polyline with its running lengths, for finding a point a share of the way along. */
type Run = { pts: THREE.Vector3[]; at: number[]; len: number };
function run(pts: THREE.Vector3[]): Run {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, at, len: at[at.length - 1] };
}
function along(r: Run, f: number, out: THREE.Vector3) {
  const d = THREE.MathUtils.clamp(f, 0, 1) * r.len;
  let i = 1;
  while (i < r.at.length - 1 && r.at[i] < d) i++;
  const seg = r.at[i] - r.at[i - 1];
  return out.lerpVectors(r.pts[i - 1], r.pts[i], seg > 0 ? (d - r.at[i - 1]) / seg : 0);
}

/** The moment's links: every hop between a tagged device and the cloud, by child id. */
function linksOf(m: Moment): DeviceId[] {
  const set = new Set<DeviceId>();
  for (const d of m.tags) for (const x of upPath(d)) if (x !== "cloud" && PARENT[x]) set.add(x);
  return [...set];
}

/** A round soft dot for the beads. */
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function Wires() {
  const size = useThree((s) => s.size);
  const group = useRef<THREE.Group>(null);
  // one set of lines per moment, made when it first shows
  const built = useMemo(() => new Map<string, { lines: Map<DeviceId, Line2>; links: DeviceId[]; runs: Map<string, Run> }>(), []);
  const material = useMemo(
    () => new LineMaterial({ color: LINE, linewidth: 1.6, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    [],
  );
  const downMaterial = useMemo(
    () => new LineMaterial({ color: LINE_DOWN, linewidth: 1.4, transparent: true, opacity: 0, depthWrite: false, dashed: true, dashSize: 1.2, gapSize: 1.2, toneMapped: false }),
    [],
  );
  const points = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const m = new THREE.PointsMaterial({ size: 13, sizeAttenuation: false, vertexColors: true, map: dotTexture(), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 10;
    return p;
  }, []);
  const fade = useRef(0);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    material.resolution.set(size.width, size.height);
    downMaterial.resolution.set(size.width, size.height);
  }, [size, material, downMaterial]);

  function get(m: Moment) {
    let b = built.get(m.id);
    if (b) return b;
    const cloud = new THREE.Vector3(...m.cloud);
    const lines = new Map<DeviceId, Line2>();
    const runs = new Map<string, Run>();
    const links = linksOf(m);
    for (const child of links) {
      const pts = route(child, cloud);
      if (!pts || pts.length < 2) continue;
      runs.set(`${child}>${PARENT[child]}`, run(pts));
      const geo = new LineGeometry().setPositions(pts.flatMap((p) => [p.x, p.y, p.z]));
      const line = new Line2(geo, material);
      line.computeLineDistances();
      line.frustumCulled = false;
      line.renderOrder = 9;
      lines.set(child, line);
      group.current?.add(line);
    }
    if (m.phone) {
      const phone = new THREE.Vector3(...m.phone);
      runs.set("cloud>phone", run(new THREE.QuadraticBezierCurve3(cloud, new THREE.Vector3(phone.x, cloud.y * 0.7, phone.z), phone).getPoints(24)));
    }
    b = { lines, links, runs };
    built.set(m.id, b);
    return b;
  }

  /** One hop of a path as a run, either way along its link. */
  function hop(b: ReturnType<typeof get>, a: DeviceId, c: DeviceId): { r: Run; rev: boolean } | null {
    const fwd = b.runs.get(`${a}>${c}`);
    if (fwd) return { r: fwd, rev: false };
    const back = b.runs.get(`${c}>${a}`);
    return back ? { r: back, rev: true } : null;
  }

  useFrame((_, delta) => {
    const m = story.moment;
    fade.current = THREE.MathUtils.damp(fade.current, story.open ? 1 : 0, 3, delta);
    for (const [id, b] of built) for (const line of b.lines.values()) line.visible = !!m && id === m.id && fade.current > 0.01;
    const pos = points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = points.geometry.getAttribute("color") as THREE.BufferAttribute;
    let n = 0;
    if (m && story.state && fade.current > 0.01) {
      const b = get(m);
      const down = story.state.linkDown;
      material.opacity = 0.55 * fade.current;
      downMaterial.opacity = 0.5 * fade.current;
      const gw = b.lines.get("gateway");
      if (gw) gw.material = down ? downMaterial : material;

      for (const pk of packetsAt(m.rec.cues, story.t, b.links, down, story.state.alarm)) {
        const hops = pk.path.length - 1;
        for (const [k, back] of TRAIL.entries()) {
          if (n >= MAX) break;
          const f = pk.p * hops - back * hops;
          if (f < 0) continue;
          const i = Math.min(Math.floor(f), hops - 1);
          const h = hop(b, pk.path[i], pk.path[i + 1]);
          if (!h) continue;
          const local = f - i;
          along(h.r, h.rev ? 1 - local : local, tmp);
          pos.setXYZ(n, tmp.x, tmp.y, tmp.z);
          const c = COLOR[pk.kind], s = GLOW * fade.current * (1 - k * 0.35);
          col.setXYZ(n, c.r * s, c.g * s, c.b * s);
          n++;
        }
      }
    }
    points.geometry.setDrawRange(0, n);
    pos.needsUpdate = col.needsUpdate = n > 0;
  }, -1);

  // the anchors module needs the scene's devices; touch it once so the first moment builds quickly
  useEffect(() => void anchorOf("gateway", new THREE.Vector3()), []);

  return (
    <group ref={group} name="story-wires">
      <primitive object={points} />
    </group>
  );
}
