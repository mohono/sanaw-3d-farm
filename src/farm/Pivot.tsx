import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { farmClock } from "../kit/clock";
import { emitDust } from "./Dust";
import { pivot, towerRadii } from "./layout";
import { dropsAlong, gunGeometry, overhangGeometry, PIPE_Y, PLATE_Y, pivotPointGeometry, pivotTopGeometry, spanGeometry, towerWheel, WHEEL_R } from "./pivotModel";
import { gunOn, pivotAt, pivotClock, pivotUniform } from "./pivotSim";
import { storyOn } from "../story/now";
import { V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { fleetMaterials } from "../kit/livery";
import { groundAt } from "../land/terrain";
import { rng } from "../land/Wheat";
import { refreshShadows } from "../perf";
import { sunDirection } from "../land/SkyDome";
import { CANOPY } from "./Maize";

// The center pivot at work over the maize, going round its field: its spans follow the towers, the
// wheels turn, every spray plate throws its umbrella of water onto the canopy, and the end
// sprinkler sweeps the outer ring. Since it never stops, the arm stays out of the
// static shadow map; its shadow is a soft strip thrown across the canopy, away from the low sun.

const SPAN = pivot.spans[0];
/** How many spans, and so the index the overhang goes by among the spray plates. */
const N = pivot.spans.length;
const OVERHANG = pivot.overhang;
/** End gun: a short jet, in scale with this small machine, swinging ±40° about the arm's line every 36 s. */
const GUN_SWING = 0.7, GUN_PERIOD = 36;

function Merged({ parts, cast = false }: { parts: Map<SiteFinish, THREE.BufferGeometry>; cast?: boolean }) {
  const sm = siteMaterials();
  return (
    <>
      {[...parts].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} castShadow={cast} receiveShadow />
      ))}
    </>
  );
}

/** The spray from one plate: a shallow open cone of streaked water, apex at the plate. */
function sprayGeometry() {
  return new THREE.CylinderGeometry(0.06, 1.9, 0.5, 14, 1, true).translate(0, -0.25, 0);
}

/**
 * Water in flight: fine streaks of droplets along v (down a spray cone, from the plate out to
 * where it lands) or along u (down the jet), thickest near the source and thinning out.
 */
function streakTexture(seed: number, along: "u" | "v") {
  const W = 512, H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  for (let i = 0; i < 1400; i++) {
    const t = r();
    g.fillStyle = `rgba(255,255,255,${(0.15 + r() * 0.5) * (along === "v" ? 1 - t * 0.7 : 1)})`;
    if (along === "v") g.fillRect(r() * W, t * H, 1, 2 + r() * 6);
    else g.fillRect(r() * W, r() * H, 4 + r() * 14, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** The end gun's jet: a tube along its trajectory, in the gun's frame (+x out, from the nozzle). */
function jetGeometry(drop: number) {
  const start = 0.9, reach = pivot.gunReach - start;
  const rise = reach * Math.tan(0.42);
  const pts: THREE.Vector3[] = [];
  // Match the nozzle angle and land at the canopy on the outer edge.
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    pts.push(V(start + reach * u, 0.55 + rise * u - (rise + drop) * u * u, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.09, 6, false);
}

export function Pivot() {
  const gC = groundAt(pivot.x, pivot.z);
  const point = useMemo(() => pivotPointGeometry(gC), [gC]);
  const top = useMemo(pivotTopGeometry, []);
  const span = useMemo(() => spanGeometry(SPAN), []);
  const over = useMemo(() => overhangGeometry(OVERHANG), []);
  const gun = useMemo(gunGeometry, []);
  const wheel = useMemo(towerWheel, []);
  // the jet falls from the gun to the top of the maize
  const jet = useMemo(() => jetGeometry(PIPE_Y + 0.24 + 0.55 - CANOPY), []);
  const spray = useMemo(sprayGeometry, []);
  const fm = fleetMaterials();
  const sm = siteMaterials();
  const mats = useMemo(() => {
    const sprayMap = streakTexture(4, "v");
    const jetMap = streakTexture(9, "u");
    jetMap.repeat.set(6, 1);
    return {
      spray: new THREE.MeshBasicMaterial({ color: "#e4ecee", alphaMap: sprayMap, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      jet: new THREE.MeshBasicMaterial({ color: "#eef3f4", alphaMap: jetMap, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }),
    };
  }, []);

  const spans = useRef<(THREE.Group | null)[]>([]);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const topRef = useRef<THREE.Group>(null);
  const overRef = useRef<THREE.Group>(null);
  const gunRef = useRef<THREE.Group>(null);
  const jetRef = useRef<THREE.Mesh>(null);
  const sprays = useRef<THREE.InstancedMesh>(null);
  /** Every spray plate: which span (N = overhang) and how far along it. */
  const plates = useMemo(() => {
    const out: { span: number; d: number }[] = [];
    for (let s = 0; s < N; s++) for (const d of dropsAlong(SPAN)) out.push({ span: s, d: d + 0.16 });
    for (let d = 2.45; d < OVERHANG - 0.6; d += 2.45) out.push({ span: N, d });
    return out;
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), b: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), v: new THREE.Vector3(), up: V(0, 1, 0), x: V(0, 0, 0), z: V(0, 0, 0), y: V(0, 0, 0) }), []);
  const armShadow = useRef<THREE.Mesh>(null);
  // how far the arm's shadow falls across the canopy, and which way
  const shadowAt = useMemo(() => {
    const sun = sunDirection(), len = Math.hypot(sun.x, sun.z), k = (PIPE_Y - CANOPY) / (sun.y / len);
    return { x: (-sun.x / len) * k, z: (-sun.z / len) * k, y: gC + CANOPY + 0.12 };
  }, [gC]);
  const stripGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), []);
  const stripMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.2, depthWrite: false }), []);

  useEffect(() => refreshShadows(), []);

  useFrame((_, delta) => {
    // the platform story may hold the pivot stopped until its recording switches it on
    const running = storyOn("maize.pivot") ?? true;
    const st = pivotAt(pivotClock(farmClock.t, running));
    const pts = [V(pivot.x, gC + PIPE_Y, pivot.z)];
    towerRadii.forEach((r, i) => {
      const x = pivot.x + Math.cos(st.theta[i]) * r, z = pivot.z + Math.sin(st.theta[i]) * r;
      pts.push(V(x, groundAt(x, z) + PIPE_Y, z));
    });
    // each span from the joint before it to its own tower, its x axis along the pipe, y up
    const frames: THREE.Matrix4[] = [], basis: THREE.Matrix4[] = [], lens: number[] = [];
    for (let i = 0; i < N; i++) {
      const g = spans.current[i];
      const a = pts[i], b = pts[i + 1];
      tmp.x.subVectors(b, a);
      const len = tmp.x.length();
      tmp.x.normalize();
      tmp.z.crossVectors(tmp.x, tmp.up).normalize();
      tmp.y.crossVectors(tmp.z, tmp.x);
      const m = new THREE.Matrix4().makeBasis(tmp.x, tmp.y, tmp.z).setPosition(a);
      frames.push(m.clone().multiply(tmp.b.makeScale(len / SPAN, 1, 1)));
      basis.push(m);
      lens.push(len);
      if (g) {
        g.position.copy(a);
        g.quaternion.setFromRotationMatrix(m);
        g.scale.set(len / SPAN, 1, 1);
      }
      // wheels turn with the distance that tower has driven
      for (const k of [0, 1]) {
        const w = wheels.current[i * 2 + k];
        if (w) w.rotation.z = -st.dist[i] / WHEEL_R;
      }
    }
    if (topRef.current) {
      topRef.current.position.copy(pts[0]);
      topRef.current.rotation.y = -st.theta[0];
    }
    const over = basis[N - 1].clone().setPosition(pts[N]);
    if (overRef.current) {
      overRef.current.position.copy(pts[N]);
      overRef.current.quaternion.setFromRotationMatrix(over);
    }
    // Swing across the outer ring throughout the turn.
    const on = running && gunOn(st.theta[N - 1]);
    const phase = (farmClock.t % GUN_PERIOD) / GUN_PERIOD;
    const swing = (Math.abs(phase * 2 - 1) * 2 - 1) * GUN_SWING;
    if (gunRef.current) gunRef.current.rotation.y = swing;
    if (jetRef.current) jetRef.current.visible = on;
    pivotUniform.value.set(st.theta[N - 1], on ? 1 : 0);

    // the spray under every plate, turning slowly
    const im = sprays.current;
    if (im) im.visible = running;
    if (im && running) {
      plates.forEach((pl, i) => {
        tmp.v.set(pl.span < N ? (pl.d * lens[pl.span]) / SPAN : pl.d, PLATE_Y - PIPE_Y + 0.08, 0).applyMatrix4(pl.span < N ? basis[pl.span] : over);
        tmp.q.setFromAxisAngle(tmp.up, i * 1.7 + farmClock.t * 0.9);
        tmp.m.compose(tmp.v, tmp.q, tmp.s.set(1, 1, 1));
        im.setMatrixAt(i, tmp.m);
        // a little mist drifts off downwind now and then
        if (Math.random() < Math.min(delta, 0.1) * 0.08) emitDust(tmp.v.x, tmp.v.y - 0.3, tmp.v.z, 0, 0.1, 0, 4, 1.5, 4.5, 2);
      });
      im.instanceMatrix.needsUpdate = true;
    }
    if (on && gunRef.current && Math.random() < Math.min(delta, 0.1) * 6) {
      const land = gunRef.current.localToWorld(tmp.v.set(pivot.gunReach, CANOPY - PIPE_Y - 0.24, 0));
      emitDust(land.x, land.y, land.z, 0, 0.2, 0, 3, 1.5, 4, 2);
    }
    // the arm's shadow
    const sh = armShadow.current;
    if (sh) {
      sh.position.set(pivot.x + shadowAt.x, shadowAt.y, pivot.z + shadowAt.z);
      sh.rotation.y = -st.theta[N - 1];
      sh.scale.set(towerRadii[N - 1] + OVERHANG, 1, 0.9);
    }
  });

  const wheelAt = (i: number, k: number) => (
    <group key={k} position={[SPAN, -PIPE_Y + WHEEL_R, k ? 1.55 : -1.55]} rotation-y={Math.PI / 2}>
      <group ref={(g) => void (wheels.current[i * 2 + k] = g)}>
        <mesh geometry={wheel.tyre} material={fm.rubber} receiveShadow />
        <mesh geometry={wheel.rim} material={sm.galv} receiveShadow />
      </group>
    </group>
  );

  return (
    <group name="center-pivot">
      <Merged parts={point} cast />
      <mesh ref={armShadow} geometry={stripGeo} material={stripMat} renderOrder={1} />
      <group ref={topRef}>
        <Merged parts={top} />
      </group>
      {pivot.spans.map((_, i) => (
        <group key={i} ref={(g) => void (spans.current[i] = g)}>
          <Merged parts={span} />
          {[0, 1].map((k) => wheelAt(i, k))}
        </group>
      ))}
      <group ref={overRef}>
        <Merged parts={over} />
        <group ref={gunRef} position={[OVERHANG, 0.24, 0]}>
          <Merged parts={gun} />
          <mesh ref={jetRef} geometry={jet} material={mats.jet} />
        </group>
        <mesh position={[OVERHANG, 0.6, 0]}>
          <sphereGeometry args={[0.1, 10, 8]} />
          <meshStandardMaterial color="#f39a1e" emissive="#ff8a00" emissiveIntensity={1.4} />
        </mesh>
      </group>
      <instancedMesh ref={sprays} args={[spray, mats.spray, plates.length]} frustumCulled={false} />
    </group>
  );
}
