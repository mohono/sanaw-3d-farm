import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { deviceLeds } from "../smart/Network";
import { momentSpans } from "../tour/chapters";
import { tour } from "../tour/state";
import { dock } from "./clock";
import type { DeviceId } from "./cues";
import { RTL } from "./lang";
import { anchorOf, PARENT, route, upPath } from "./network";
import { story } from "./now";
import { labelsFor } from "./payload";
import { ledgerAt, packetsAt, type Packet, type PacketKind } from "./traffic";
import type { Moment } from "./moments";

// The network drawn on the farm. Until the farm goes digital (the switch-on moment) there is none.
// During the switch-on the cables draw out from the gateway to each station as the gateway finds
// them, and from then on the whole estate's network stays faintly on. While a moment plays its own
// links are drawn a little brighter, along the real cables the kit lays, and each packet runs along
// them as a thin streak of light: its head a crisp point, its tail as long as the way it covered in
// the last instant, so it stretches on the long runs and gathers at each box. Every box it passes
// flashes its status lamp; where it lands a ring spreads; what it carries rides beside it in a small
// chip. Readings cyan, commands amber, alarms red, health checks a faint grey.

const COLOR: Record<PacketKind, THREE.Color> = {
  data: new THREE.Color("#4fd8ff"),
  cmd: new THREE.Color("#ffb84d"),
  health: new THREE.Color("#a9bccb"),
  alarm: new THREE.Color("#ff5d5d"),
};
/** How strongly each kind is drawn. */
const STRENGTH: Record<PacketKind, number> = { data: 1, cmd: 1, alarm: 1.1, health: 0.32 };
/** A streak's tail: the way covered over this many seconds, in this many points. */
const WINDOW = 0.3, HEALTH_WINDOW = 0.18, SAMPLES = 10;
const MAX_PACKETS = 64;
const MAX_SEGMENTS = MAX_PACKETS * (SAMPLES - 1);
const MAX_SPARKS = 256;
const MAX_CHIPS = 6;
/** Steady travel speed along a cable, m/s, and the shortest and longest a hop takes, s. */
const SPEED = 35, HOP_MIN = 0.8, HOP_MAX = 3.0;
/** The estate's network, once the farm is digital: how faint it stays between moments. */
const RESTING = 0.1;
/** A ring spreading where a packet lands, s. */
const RING = 0.8;

const LINE = new THREE.Color("#a7f3e4");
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

/** The moment's links, by child id: every hop between the cloud and a device it tags or its recording names. */
function linksOf(m: Moment, withCues = true): DeviceId[] {
  const set = new Set<DeviceId>();
  const add = (d: unknown) => {
    if (typeof d === "string") for (const x of upPath(d)) if (x !== "cloud" && PARENT[x]) set.add(x);
  };
  m.tags.forEach(add);
  if (withCues) for (const c of m.rec.cues) for (const k of ["device", "from", "to"]) add((c as unknown as Record<string, unknown>)[k]);
  return [...set];
}

/** Many lines as one set of segments (one draw call), each drawn out from its parent's end; `reveal` shows the first share of every line at once. */
function merged(list: THREE.Vector3[][], material: LineMaterial) {
  const segs: { o: number; a: THREE.Vector3; b: THREE.Vector3 }[] = [];
  for (const pts of list) {
    const r = run([...pts].reverse());
    for (let i = 1; i < r.pts.length; i++) segs.push({ o: r.len > 0 ? r.at[i - 1] / r.len : 0, a: r.pts[i - 1], b: r.pts[i] });
  }
  segs.sort((x, y) => x.o - y.o);
  const geo = new LineSegmentsGeometry().setPositions(segs.flatMap(({ a, b }) => [a.x, a.y, a.z, b.x, b.y, b.z]));
  const mesh = new LineSegments2(geo, material);
  mesh.computeLineDistances();
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  const orders = segs.map((x) => x.o);
  return {
    mesh,
    reveal(f: number) {
      if (f >= 1) return void (geo.instanceCount = orders.length);
      let lo = 0, hi = orders.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (orders[mid] < f) lo = mid + 1;
        else hi = mid;
      }
      geo.instanceCount = lo;
    },
  };
}
type Merged = ReturnType<typeof merged>;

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

/** Smoother step, softened: a packet slows into each box and leaves it again, but never stops dead. */
const ease = (x: number) => {
  const s = x * x * x * (x * (x * 6 - 15) + 10);
  return x + (s - x) * 0.7;
};

/** How far through the switch-on the drawing is: stations' cables first, then the modules' (0 → 1 each). */
function switchOn(t: number) {
  const s = momentSpans.find((m) => m.id === "switchon");
  if (!s) return { stations: 1, modules: 1, on: true };
  const x = t - s.t0;
  return { stations: THREE.MathUtils.smoothstep(x, 3.6, 9), modules: THREE.MathUtils.smoothstep(x, 7, 14), on: t >= s.t0 + 3.6 };
}

/** Points drawn as crisp dots (a packet's head, a lamp's flash) or thin rings (a landing), each its own size and colour. */
function sparkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float size;
      attribute float shape;
      varying vec3 vColor;
      varying float vShape;
      uniform float uScale;
      void main() {
        vColor = color;
        vShape = shape;
        gl_PointSize = size * uScale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vShape;
      void main() {
        float r = length(gl_PointCoord * 2.0 - 1.0);
        float a;
        vec3 c = vColor;
        if (vShape < 0.5) {
          // a dot: a hard white core in a short soft edge
          a = smoothstep(1.0, 0.55, r);
          c = mix(vColor, vec3(max(vColor.r, max(vColor.g, vColor.b))), smoothstep(0.45, 0.0, r) * 0.7);
        } else {
          // a ring, one pixel or two wide
          a = smoothstep(0.14, 0.0, abs(r - 0.82));
        }
        // the colour is hue times strength: drawn as the hue at that opacity (shows on bright glass too)
        float lum = max(c.r, max(c.g, c.b));
        a *= min(lum, 1.0);
        if (a < 0.01) discard;
        vec3 hue = c / max(lum, 1e-3);
        gl_FragColor = vec4(hue * (1.0 + 0.5 * smoothstep(1.0, 2.0, lum)), a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export function Wires() {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const camera = useThree((s) => s.camera);
  const group = useRef<THREE.Group>(null);
  // one set of lines per moment, made when it first shows
  const built = useMemo(() => new Map<string, { lines: Map<DeviceId, Drawn>; nets: { stations: Merged; rest: Merged }; links: DeviceId[]; beats: DeviceId[]; runs: Map<string, Run> }>(), []);
  const material = useMemo(() => new LineMaterial({ color: LINE, linewidth: 1.3, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
  const downMaterial = useMemo(
    () => new LineMaterial({ color: LINE_DOWN, linewidth: 1.2, transparent: true, opacity: 0, depthWrite: false, dashed: true, dashSize: 1.2, gapSize: 1.2, toneMapped: false }),
    [],
  );
  const restMaterial = useMemo(() => new LineMaterial({ color: LINE, linewidth: 1, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);

  // the packets' streaks: one set of line segments, its colours fading to nothing down each tail
  const streaks = useMemo(() => {
    const geo = new LineSegmentsGeometry();
    geo.setPositions(new Float32Array(MAX_SEGMENTS * 6));
    geo.setColors(new Float32Array(MAX_SEGMENTS * 6));
    geo.instanceCount = 0;
    const mat = new LineMaterial({ vertexColors: true, linewidth: 2.4, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    // the vertex colour is hue times strength: drawn as the hue at that opacity, so a streak shows on the bright glass as well as on the ground
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "gl_FragColor = vec4( diffuseColor.rgb, alpha );",
        `float lum = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
        vec3 hue = diffuseColor.rgb / max( lum, 1e-3 );
        gl_FragColor = vec4( mix( hue, vec3( 1.0 ), smoothstep( 0.9, 1.4, lum ) * 0.55 ) * ( 1.0 + 0.4 * smoothstep( 0.9, 1.4, lum ) ), min( lum, 1.0 ) * alpha );`,
      );
    };
    mat.customProgramCacheKey = () => "story-streak";
    const l = new LineSegments2(geo, mat);
    l.frustumCulled = false;
    l.renderOrder = 10;
    return l;
  }, []);
  // heads, lamp flashes and landing rings
  const sparks = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("size", new THREE.BufferAttribute(new Float32Array(MAX_SPARKS), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("shape", new THREE.BufferAttribute(new Float32Array(MAX_SPARKS), 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const p = new THREE.Points(g, sparkMaterial());
    p.frustumCulled = false;
    p.renderOrder = 11;
    return p;
  }, []);
  // what the packets carry, in small chips beside them
  const chips = useMemo(() => {
    const layer = document.createElement("div");
    layer.className = "story-chips";
    layer.dir = RTL ? "rtl" : "ltr";
    const list = Array.from({ length: MAX_CHIPS }, () => {
      const el = document.createElement("div");
      el.className = "story-chip";
      layer.append(el);
      return { el, text: "", kind: "", shown: false };
    });
    return { layer, list };
  }, []);
  const leds = useMemo(() => deviceLeds(), []);

  const fade = useRef(0);
  const restFade = useRef(0);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const proj = useMemo(() => new THREE.Vector3(), []);
  // the whole estate's cables (not the internet's arcs: those belong to each moment's own sky)
  const resting = useRef<{ stations: Merged; rest: Merged } | null>(null);

  useEffect(() => {
    for (const m of [material, downMaterial, restMaterial, streaks.material]) m.resolution.set(size.width, size.height);
    (sparks.material as THREE.ShaderMaterial).uniforms.uScale.value = dpr;
  }, [size, dpr, material, downMaterial, restMaterial, streaks, sparks]);

  useEffect(() => {
    document.body.append(chips.layer);
    return () => chips.layer.remove();
  }, [chips]);

  /** A station's cable back to the office, and the office's own links, draw out first. */
  const first = (child: DeviceId) => PARENT[child] === "gateway" || child === "gateway" || child === "server";

  function restingLines() {
    if (resting.current) return resting.current;
    const nowhere = new THREE.Vector3();
    const stations: THREE.Vector3[][] = [], rest: THREE.Vector3[][] = [];
    for (const child of Object.keys(PARENT)) {
      if (PARENT[child] === "cloud") continue;
      const pts = route(child, nowhere);
      if (pts && pts.length > 1) (first(child) ? stations : rest).push(pts);
    }
    const out = { stations: merged(stations, restMaterial), rest: merged(rest, restMaterial) };
    group.current?.add(out.stations.mesh, out.rest.mesh);
    return (resting.current = out);
  }

  function get(m: Moment) {
    let b = built.get(m.id);
    if (b) return b;
    const cloud = new THREE.Vector3(...m.cloud);
    const lines = new Map<DeviceId, Drawn>();
    const runs = new Map<string, Run>();
    const links = linksOf(m);
    const stations: THREE.Vector3[][] = [], rest: THREE.Vector3[][] = [];
    for (const child of links) {
      const pts = route(child, cloud);
      if (!pts || pts.length < 2) continue;
      runs.set(`${child}>${PARENT[child]}`, run(pts));
      // the internet's arcs on their own (the modem's goes dashed when the link is down); the cables merged
      if (PARENT[child] === "cloud") {
        const drawn = lineFrom(pts, material);
        lines.set(child, drawn);
        group.current?.add(drawn.line);
      } else (first(child) ? stations : rest).push(pts);
    }
    const nets = { stations: merged(stations, material), rest: merged(rest, material) };
    group.current?.add(nets.stations.mesh, nets.rest.mesh);
    if (m.phone) {
      const phone = new THREE.Vector3(...m.phone);
      runs.set("cloud>phone", run(new THREE.QuadraticBezierCurve3(cloud, new THREE.Vector3(phone.x, cloud.y * 0.7, phone.z), phone).getPoints(24)));
    }
    // health checks run on the links of what the moment tags (not on every relay its recording names)
    b = { lines, nets, links, beats: linksOf(m, false), runs };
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

  /** Where a packet is at share p of its path (eased within each hop). */
  function at(b: ReturnType<typeof get>, pk: Packet, p: number, out: THREE.Vector3) {
    let i = 0, acc = 0;
    while (i < pk.w.length - 1 && acc + pk.w[i] < p) acc += pk.w[i++];
    const local = ease(THREE.MathUtils.clamp((p - acc) / pk.w[i], 0, 1));
    const h = hop(b, pk.path[i], pk.path[i + 1]);
    if (!h) return null;
    return along(h.r, h.rev ? 1 - local : local, out);
  }

  useFrame((_, delta) => {
    const m = story.moment;
    const sw = switchOn(tour.time);

    // the estate's network: nothing before the switch-on, drawn out during it, faintly on after it
    restFade.current = THREE.MathUtils.damp(restFade.current, tour.ready && sw.on ? 1 : 0, 1.5, delta);
    restMaterial.opacity = RESTING * restFade.current;
    if (restFade.current > 0.005) {
      const r = restingLines();
      r.stations.mesh.visible = r.rest.mesh.visible = true;
      r.stations.reveal(sw.stations);
      r.rest.reveal(sw.modules);
    } else if (resting.current) resting.current.stations.mesh.visible = resting.current.rest.mesh.visible = false;

    // the moment's own links, brighter, fading in and out slowly
    fade.current = THREE.MathUtils.damp(fade.current, story.open ? 1 : 0, 1.6, delta);
    for (const [id, b] of built) {
      const on = !!m && id === m.id && fade.current > 0.01;
      for (const d of b.lines.values()) {
        d.line.visible = on;
        reveal(d, 1);
      }
      b.nets.stations.mesh.visible = b.nets.rest.mesh.visible = on;
      // during the switch-on they draw out with the estate's
      b.nets.stations.reveal(m?.id === "switchon" ? sw.stations : 1);
      b.nets.rest.reveal(m?.id === "switchon" ? sw.modules : 1);
    }

    const sPos = (streaks.geometry.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute).data;
    const sCol = (streaks.geometry.getAttribute("instanceColorStart") as THREE.InterleavedBufferAttribute).data;
    const pos = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
    const siz = sparks.geometry.getAttribute("size") as THREE.BufferAttribute;
    const shp = sparks.geometry.getAttribute("shape") as THREE.BufferAttribute;
    let segs = 0, n = 0, chip = 0;
    const spark = (p: THREE.Vector3, c: THREE.Color, s: number, px: number, ring: boolean) => {
      if (n >= MAX_SPARKS || s <= 0.004) return;
      pos.setXYZ(n, p.x, p.y, p.z);
      col.setXYZ(n, c.r * s, c.g * s, c.b * s);
      siz.setX(n, px);
      shp.setX(n, ring ? 1 : 0);
      n++;
    };

    story.ledger = null;
    story.hot.clear();
    if (m && story.state && fade.current > 0.01) {
      const b = get(m);
      const down = story.state.linkDown;
      material.opacity = 0.34 * fade.current;
      downMaterial.opacity = 0.45 * fade.current;
      // the internet: the modem's link to the cloud, cut while it is down
      const net = b.lines.get("modem");
      if (net) net.line.material = down ? downMaterial : material;

      const hopTime = (a: DeviceId, c: DeviceId) => {
        const h = hop(b, a, c);
        return THREE.MathUtils.clamp((h ? h.r.len : 30) / SPEED, HOP_MIN, HOP_MAX);
      };
      const labels = labelsFor(m);
      story.ledger = ledgerAt(m.rec.cues, story.t, b.beats, down, hopTime, labels);
      const cloud = new THREE.Vector3(...m.cloud), phone = m.phone ? new THREE.Vector3(...m.phone) : undefined;
      const right = (1 - dock.cover) * size.width - 12;

      for (const pk of packetsAt(m.rec.cues, story.t, b.beats, down, story.state.alarm, hopTime, labels)) {
        const c = COLOR[pk.kind], strength = STRENGTH[pk.kind] * fade.current;
        const health = pk.kind === "health";
        // the hop it is on, for the architecture tree
        if (pk.p <= 1 && !health) {
          let i = 0, acc = 0;
          while (i < pk.w.length - 1 && acc + pk.w[i] < pk.p) acc += pk.w[i++];
          story.hot.add(pk.path[i]);
          story.hot.add(pk.path[i + 1]);
        }
        // the streak: the way covered over the last instant, brightest at the head
        const win = (health ? HEALTH_WINDOW : WINDOW) / pk.dur;
        const head = Math.min(pk.p, 1);
        const drain = pk.p > 1 ? 1 - Math.min((pk.p - 1) * pk.dur / 0.25, 1) : 1;
        if (segs + SAMPLES - 1 <= MAX_SEGMENTS && drain > 0) {
          let prev: THREE.Vector3 | null = null;
          for (let k = 0; k < SAMPLES; k++) {
            const q = THREE.MathUtils.clamp(pk.p - (k / (SAMPLES - 1)) * win, 0, 1);
            const v = at(b, pk, q, tmp);
            if (!v) break;
            if (prev) {
              const o = segs * 6;
              sPos.array[o] = prev.x; sPos.array[o + 1] = prev.y; sPos.array[o + 2] = prev.z;
              sPos.array[o + 3] = v.x; sPos.array[o + 4] = v.y; sPos.array[o + 5] = v.z;
              const a0 = Math.pow(1 - (k - 1) / (SAMPLES - 1), 1.6) * strength * drain * 1.3;
              const a1 = Math.pow(1 - k / (SAMPLES - 1), 1.6) * strength * drain * 1.3;
              sCol.array[o] = c.r * a0; sCol.array[o + 1] = c.g * a0; sCol.array[o + 2] = c.b * a0;
              sCol.array[o + 3] = c.r * a1; sCol.array[o + 4] = c.g * a1; sCol.array[o + 5] = c.b * a1;
              segs++;
            }
            prev = (prev ?? new THREE.Vector3()).copy(v);
          }
        }
        const hp = at(b, pk, head, tmp)?.clone();
        if (hp && pk.p <= 1 && !health) spark(hp, c, strength * 1.5, 6.5, false);

        // the boxes it passes flash their lamps; where it lands, a ring spreads
        let acc = 0;
        for (let j = 0; j < pk.path.length; j++) {
          const dt = (pk.p - acc) * pk.dur;
          acc += pk.w[j] ?? 0;
          if (dt < -0.12 || dt > RING) continue;
          const id = pk.path[j];
          if (id === "cloud") continue;
          const place = leds.get(id) ?? anchorOf(id, cloud, phone);
          if (!place) continue;
          const amp = dt < 0 ? 1 + dt / 0.12 : Math.exp(-dt / 0.22);
          spark(place, c, amp * strength * 2.2, 4 + 5 * amp, false);
          const last = j === pk.path.length - 1;
          if (dt >= 0 && (last || j === 0) && !health) {
            const f = dt / RING, e = 1 - Math.pow(1 - f, 3);
            spark(place, c, (1 - f) * (1 - f) * strength * (last ? 1.1 : 0.5), (last ? 10 : 6) + (last ? 46 : 22) * e, true);
          }
        }

        // what it carries, beside its head
        if (hp && pk.label && !health && pk.p <= 1 && chip < MAX_CHIPS) {
          proj.copy(hp).project(camera);
          const x = ((proj.x + 1) / 2) * size.width, y = ((1 - proj.y) / 2) * size.height;
          if (proj.z > -1 && proj.z < 1 && x > 8 && x < right && y > 8 && y < size.height - 8) {
            const ch = chips.list[chip++];
            const text = pk.kind === "cmd" ? `↓ ${pk.label}` : pk.label;
            if (ch.text !== text) ch.el.textContent = ch.text = text;
            if (ch.kind !== pk.kind) {
              ch.el.classList.remove(`k-${ch.kind}`);
              ch.el.classList.add(`k-${pk.kind}`);
              ch.kind = pk.kind;
            }
            ch.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
            if (!ch.shown) ch.el.classList.add("on");
            ch.shown = true;
          }
        }
      }
    }
    for (let k = chip; k < MAX_CHIPS; k++) {
      const ch = chips.list[k];
      if (ch.shown) ch.el.classList.remove("on");
      ch.shown = false;
    }
    (streaks.geometry as LineSegmentsGeometry).instanceCount = segs;
    if (segs) sPos.needsUpdate = sCol.needsUpdate = true;
    sparks.geometry.setDrawRange(0, n);
    pos.needsUpdate = col.needsUpdate = siz.needsUpdate = shp.needsUpdate = n > 0;
  }, -1);

  // the anchors module needs the scene's devices; touch it once so the first moment builds quickly
  useEffect(() => void anchorOf("gateway", new THREE.Vector3()), []);

  return (
    <group ref={group} name="story-wires">
      <primitive object={streaks} />
      <primitive object={sparks} />
    </group>
  );
}
