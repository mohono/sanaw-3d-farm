import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { momentSpans } from "../tour/chapters";
import { tour } from "../tour/state";
import type { DeviceId } from "./cues";
import { anchorOf, PARENT, route, upPath } from "./network";
import { story } from "./now";
import { packetsAt, type PacketKind } from "./traffic";
import type { Moment } from "./moments";

// The network drawn on the farm. Until the farm goes digital (the switch-on moment) there is none.
// During the switch-on the cables draw out from the gateway to each station as the gateway finds
// them, and from then on the whole estate's network stays faintly on. While a moment plays its own
// links are drawn brighter, and the packets on them travel as small glowing beads in the main site's
// colours (dark theme): readings blue, commands amber, health checks violet, alarms red. Each hop
// takes the time its real length takes at a steady speed, eased in and out, with a soft trail.

const COLOR: Record<PacketKind, THREE.Color> = {
  data: new THREE.Color("#38bdf8"),
  cmd: new THREE.Color("#fbbf24"),
  health: new THREE.Color("#c084fc"),
  alarm: new THREE.Color("#f87171"),
};
/** Beads are drawn brighter than white so the bloom picks them up. */
const GLOW = 3.2;
/** A bead and its five fading followers, as shares of its path behind it. */
const TRAIL = [0, 0.01, 0.02, 0.03, 0.042, 0.055];
const MAX = 96 * TRAIL.length;
/** Steady travel speed along a cable, m/s, and the shortest and longest a hop takes, s. */
const SPEED = 35, HOP_MIN = 0.8, HOP_MAX = 3.0;
/** The estate's network, once the farm is digital: how faint it stays between moments. */
const RESTING = 0.16;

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

/** A line along points, drawn from the parent's end (so a reveal grows out from the gateway). */
function lineFrom(pts: THREE.Vector3[], material: LineMaterial) {
  const rev = [...pts].reverse();
  const geo = new LineGeometry().setPositions(rev.flatMap((p) => [p.x, p.y, p.z]));
  const line = new Line2(geo, material);
  line.computeLineDistances();
  line.frustumCulled = false;
  line.renderOrder = 9;
  return { line, segments: rev.length - 1 };
}
type Drawn = ReturnType<typeof lineFrom>;
/** Show the first share of a line (0 → 1), from the parent's end. */
const reveal = (d: Drawn, f: number) => {
  (d.line.geometry as LineGeometry).instanceCount = Math.max(0, Math.round(d.segments * THREE.MathUtils.clamp(f, 0, 1)));
};

/** Smoother step: eases in and out with no jolt at either end. */
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** How far through the switch-on the drawing is: stations' cables first, then the modules' (0 → 1 each). */
function switchOn(t: number) {
  const s = momentSpans.find((m) => m.id === "switchon");
  if (!s) return { stations: 1, modules: 1, on: true };
  const x = t - s.t0;
  return { stations: THREE.MathUtils.smoothstep(x, 3.6, 9), modules: THREE.MathUtils.smoothstep(x, 7, 14), on: t >= s.t0 + 3.6 };
}

export function Wires() {
  const size = useThree((s) => s.size);
  const group = useRef<THREE.Group>(null);
  // one set of lines per moment, made when it first shows
  const built = useMemo(() => new Map<string, { lines: Map<DeviceId, Drawn>; links: DeviceId[]; runs: Map<string, Run> }>(), []);
  const material = useMemo(() => new LineMaterial({ color: LINE, linewidth: 1.6, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
  const downMaterial = useMemo(
    () => new LineMaterial({ color: LINE_DOWN, linewidth: 1.4, transparent: true, opacity: 0, depthWrite: false, dashed: true, dashSize: 1.2, gapSize: 1.2, toneMapped: false }),
    [],
  );
  const restMaterial = useMemo(() => new LineMaterial({ color: LINE, linewidth: 1.2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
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
  const restFade = useRef(0);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  // the whole estate's cables (not the internet's arcs: those belong to each moment's own sky)
  const resting = useRef<{ child: DeviceId; drawn: Drawn; station: boolean }[] | null>(null);

  useEffect(() => {
    for (const m of [material, downMaterial, restMaterial]) m.resolution.set(size.width, size.height);
  }, [size, material, downMaterial, restMaterial]);

  function restingLines() {
    if (resting.current) return resting.current;
    const out: { child: DeviceId; drawn: Drawn; station: boolean }[] = [];
    const nowhere = new THREE.Vector3();
    for (const child of Object.keys(PARENT)) {
      if (PARENT[child] === "cloud") continue;
      const pts = route(child, nowhere);
      if (!pts || pts.length < 2) continue;
      const drawn = lineFrom(pts, restMaterial);
      group.current?.add(drawn.line);
      out.push({ child, drawn, station: PARENT[child] === "gateway" });
    }
    return (resting.current = out);
  }

  function get(m: Moment) {
    let b = built.get(m.id);
    if (b) return b;
    const cloud = new THREE.Vector3(...m.cloud);
    const lines = new Map<DeviceId, Drawn>();
    const runs = new Map<string, Run>();
    const links = linksOf(m);
    for (const child of links) {
      const pts = route(child, cloud);
      if (!pts || pts.length < 2) continue;
      runs.set(`${child}>${PARENT[child]}`, run(pts));
      const drawn = lineFrom(pts, material);
      lines.set(child, drawn);
      group.current?.add(drawn.line);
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
    const sw = switchOn(tour.time);

    // the estate's network: nothing before the switch-on, drawn out during it, faintly on after it
    restFade.current = THREE.MathUtils.damp(restFade.current, tour.ready && sw.on ? 1 : 0, 1.5, delta);
    restMaterial.opacity = RESTING * restFade.current;
    if (restFade.current > 0.005) for (const r of restingLines()) {
      r.drawn.line.visible = true;
      reveal(r.drawn, r.station ? sw.stations : sw.modules);
    }
    else if (resting.current) for (const r of resting.current) r.drawn.line.visible = false;

    // the moment's own links, brighter, fading in and out slowly
    fade.current = THREE.MathUtils.damp(fade.current, story.open ? 1 : 0, 1.6, delta);
    for (const [id, b] of built) for (const [child, d] of b.lines) {
      d.line.visible = !!m && id === m.id && fade.current > 0.01;
      // during the switch-on they draw out with the estate's
      reveal(d, m?.id === "switchon" ? (PARENT[child] === "gateway" ? sw.stations : PARENT[child] === "cloud" ? 1 : sw.modules) : 1);
    }
    const pos = points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = points.geometry.getAttribute("color") as THREE.BufferAttribute;
    let n = 0;
    if (m && story.state && fade.current > 0.01) {
      const b = get(m);
      const down = story.state.linkDown;
      material.opacity = 0.55 * fade.current;
      downMaterial.opacity = 0.5 * fade.current;
      const gw = b.lines.get("gateway");
      if (gw) gw.line.material = down ? downMaterial : material;

      const hopTime = (a: DeviceId, c: DeviceId) => {
        const h = hop(b, a, c);
        return THREE.MathUtils.clamp((h ? h.r.len : 30) / SPEED, HOP_MIN, HOP_MAX);
      };
      for (const pk of packetsAt(m.rec.cues, story.t, b.links, down, story.state.alarm, hopTime)) {
        for (const [k, back] of TRAIL.entries()) {
          if (n >= MAX) break;
          const p = pk.p - back;
          if (p < 0) continue;
          // which hop the bead is on, by each hop's share of the time, and how far along it, eased
          let i = 0, acc = 0;
          while (i < pk.w.length - 1 && acc + pk.w[i] < p) acc += pk.w[i++];
          const local = ease(THREE.MathUtils.clamp((p - acc) / pk.w[i], 0, 1));
          const h = hop(b, pk.path[i], pk.path[i + 1]);
          if (!h) continue;
          along(h.r, h.rev ? 1 - local : local, tmp);
          pos.setXYZ(n, tmp.x, tmp.y, tmp.z);
          const c = COLOR[pk.kind];
          const s = GLOW * fade.current * Math.pow(1 - k / TRAIL.length, 1.6) * (pk.kind === "health" ? 0.6 : 1);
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
