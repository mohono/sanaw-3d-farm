import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bar, V } from "../kit/geo";
import { figureGeometry, NECK, peopleMaterial, STAFF, type Look, type Pose } from "../kit/people";
import { shadowPatch, softDisc } from "../kit/glow";
import { weathered } from "../kit/weather";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { alleyX, BIN, grading, lot, mixPad } from "./layout";
import { BIN_TRAILER, binModel, binTexture, binTrailerModel, farFigure, FORK, forkliftModel, fruitTopModel, mowerModel, narrowTractor, PLATFORM, platformModel, SPRAYER, sprayerModel, TRACTOR, wheelUnit } from "./models";
import { binRound, binsAt, EMIT, emitFwd, emitPos, FORK_REACH, forkAt, inOpen, loopAt, mowerSouth, mower, orch, platformAt, platformLine, sprayer, trackAt, TRAILER_L, wr, type BinDraw } from "./work";
import { BIN_SPOTS } from "./Yard";

// Everything that moves in the orchard, in one frame loop, so that all of it together costs about a
// dozen draws. Three tractors share one instanced body; every wheel is an instance of one lugged
// wheel, its turn written in its matrix; bins and fruit, people, small moving boxes (fork tines, the
// sprayer's fan, beacons, the side-loader's arm) likewise. Nothing casts into the sun's shadow maps,
// static or moving (all four moving slots belong to the farm's machines). Each machine has a soft
// patch under it, and out in the open the long shadow this low sun throws, as a decal that stays
// put in world direction. In an alley the rows already have it in shade, so that strip is hidden.

const looks: Record<string, Look> = STAFF;

function person(pose: Pose, look: Look) {
  const { body, head } = figureGeometry(pose, look);
  return mergeGeometries([body, head.clone().translate(0, NECK, 0)]);
}

/** A spot for one person, moved on each frame by `at`. */
type Folk = { kind: 0 | 1 | 2; at: (t: number) => { x: number; y: number; z: number; yaw: number } };
const fixed = (kind: 0 | 1 | 2, x: number, z: number, yaw: number, y = 0): Folk => ({ kind, at: () => ({ x, y: y + groundAt(x, z), z, yaw }) });
const out = { x: 0, y: 0, z: 0, yaw: 0 };

/** Pickers: moving along the trees a little at a time, facing the row either side, some on ladders. */
const a0 = alleyX(-45), a1 = alleyX(-46);
const picker = (kind: 0 | 1 | 2, x: number, z0: number, range: number, side: number, ph: number, y = 0): Folk => ({
  kind,
  at: (t) => {
    const u = ((t * 0.03 + ph) % 1) * 2;
    // a slow shuffle along the row, stopping to pick
    const k = u < 1 ? u : 2 - u, step = Math.floor(k * 8) / 8 + Math.min(1, (k * 8) % 1 * 5) / 8;
    out.x = x + side * 0.42;
    out.z = z0 + range * step;
    out.y = groundAt(out.x, out.z) + y;
    out.yaw = side > 0 ? 0 : Math.PI;
    return out;
  },
});

const FOLK: Folk[] = [
  picker(0, a0, -46, -6, 1, 0.1),
  picker(1, a0, -54, -6, -1, 0.4),
  picker(0, a1, -44, -6, -1, 0.7),
  picker(1, a1, -52, -6, 1, 0.9),
  // on their three-legged ladders, standing still to reach the tops
  fixed(0, a0 - 0.45, -60, Math.PI, 1.05),
  fixed(1, a1 + 0.45, -62, 0, 1.05),
  // on the platform: tying branches either side (their places set in the loop below)
  { kind: 1, at: (t) => ({ x: platformLine.x + 0.42, y: groundAt(platformLine.x, -90) + PLATFORM.deckY, z: platformAt(t).z - 0.9, yaw: 0 }) },
  { kind: 0, at: (t) => ({ x: platformLine.x - 0.42, y: groundAt(platformLine.x, -90) + PLATFORM.deckY, z: platformAt(t).z + 0.2, yaw: Math.PI }) },
  { kind: 1, at: (t) => ({ x: platformLine.x + 0.42, y: groundAt(platformLine.x, -90) + PLATFORM.deckY, z: platformAt(t).z + 1, yaw: 0 }) },
  // at the grading line, the mix pad, the well
  fixed(2, grading.x0 + 4.5, grading.z0 + 8.4, -Math.PI / 2),
  fixed(2, grading.x0 + 8, grading.z0 + 8.4, -Math.PI / 2),
  fixed(2, grading.x0 + 7.2, grading.z0 + 8.6, -Math.PI / 2),
  fixed(2, mixPad.x1 - 2.2, mixPad.z0 + 2.6, Math.PI),
  fixed(2, -108, -68.6, Math.PI),
];

// ── static geometry ─────────────────────────────────────────────────────────────────────────

/** A long shadow strip, along +x from the origin: unit width. */
function stripGeometry(len: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.4, 0, -0.5, -0.4, 0, 0.5, len * 0.7, 0, -0.5, len * 0.7, 0, 0.5, len, 0, -0.42, len, 0, 0.42], 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 1, 1, 1, 0.8, 1, 1, 1, 0, 1, 1, 1, 0], 4));
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
  return g;
}

const sun = sunDirection();
const SHADOW_RUN = 1 / Math.tan(Math.asin(sun.y));
const shadowAngle = Math.atan2(-sun.z, -sun.x);

const UP = V(0, 1, 0);
const tmpBins: BinDraw[] = [];

type BoxC = { m: THREE.Matrix4; c: THREE.ColorRepresentation };

export function Movers() {
  const camera = useThree((s) => s.camera);
  const geos = useMemo(
    () => ({
      tractor: narrowTractor(),
      wheel: wheelUnit(),
      sprayer: sprayerModel(),
      mower: mowerModel(),
      binT: binTrailerModel(),
      fork: forkliftModel(),
      platform: platformModel(),
      bin: binModel(),
      fruit: fruitTopModel(),
      far: farFigure(),
      people: [person("point", looks.picker), person("point", looks.picker2), person("tablet", looks.tech)],
      box: new THREE.BoxGeometry(1, 1, 1),
      disc: softDisc(),
      strip: stripGeometry(1),
    }),
    [],
  );
  const mats = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.12 });
    weathered(body, "machine");
    return {
      body,
      bin: new THREE.MeshStandardMaterial({ map: binTexture(), roughness: 0.92 }),
      fruit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
      box: new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }),
      disc: shadowPatch(0.36),
      strip: shadowPatch(0.13),
      far: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    };
  }, []);

  const r = {
    tractor: useRef<THREE.InstancedMesh>(null),
    wheel: useRef<THREE.InstancedMesh>(null),
    sprayer: useRef<THREE.Mesh>(null),
    mower: useRef<THREE.Mesh>(null),
    mowerSouth: useRef<THREE.Mesh>(null),
    binT: useRef<THREE.Mesh>(null),
    fork: useRef<THREE.Mesh>(null),
    platform: useRef<THREE.Mesh>(null),
    bin: useRef<THREE.InstancedMesh>(null),
    fruit: useRef<THREE.InstancedMesh>(null),
    box: useRef<THREE.InstancedMesh>(null),
    disc: useRef<THREE.InstancedMesh>(null),
    strip: useRef<THREE.InstancedMesh>(null),
    far: useRef<THREE.InstancedMesh>(null),
    p0: useRef<THREE.InstancedMesh>(null),
    p1: useRef<THREE.InstancedMesh>(null),
    p2: useRef<THREE.InstancedMesh>(null),
  };

  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), m2: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), c: new THREE.Color(), zAxis: V(0, 0, 1), xAxis: V(1, 0, 0) }), []);

  const STATIC_BINS = BIN_SPOTS.length;
  useLayoutEffect(() => {
    const m = r.bin.current!;
    BIN_SPOTS.forEach((b, i) => {
      tmp.q.setFromAxisAngle(UP, b.yaw);
      tmp.m.compose(tmp.p.set(b.x, b.y, b.z), tmp.q, tmp.s.set(1, 1, 1));
      m.setMatrixAt(i, tmp.m);
    });
    m.instanceMatrix.needsUpdate = true;
    for (const k of ["tractor", "wheel", "bin", "fruit", "box", "disc", "strip", "far", "p0", "p1", "p2"] as const) {
      const im = r[k].current;
      if (im) im.frustumCulled = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const t = orch.t;
    let nw = 0, nd = 0, ns = 0, nb = 0;
    const boxes: BoxC[] = [];
    const wheelMesh = r.wheel.current!, disc = r.disc.current!, strip = r.strip.current!, boxM = r.box.current!;

    /** Pose a mesh on the ground: returns its y and leaves its yaw in tmp.q. */
    const place = (x: number, z: number, fx: number, fz: number) => {
      const y = groundAt(x, z);
      tmp.q.setFromAxisAngle(UP, Math.atan2(-fz, fx));
      tmp.p.set(x, y, z);
      tmp.s.set(1, 1, 1);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      return y;
    };
    /** One wheel of the vehicle whose matrix is in tmp.m. */
    const wheel = (x: number, rad: number, width: number, z: number, roll: number) => {
      tmp.q2.setFromAxisAngle(tmp.zAxis, -roll / rad);
      tmp.m2.compose(tmp.p.set(x, rad, z), tmp.q2, tmp.s.set(rad, rad, width));
      tmp.m2.premultiply(tmp.m);
      wheelMesh.setMatrixAt(nw++, tmp.m2);
    };
    const shadow = (x: number, z: number, fx: number, fz: number, len: number, wid: number, h: number) => {
      const y = groundAt(x, z) + 0.06;
      tmp.q2.setFromAxisAngle(UP, Math.atan2(-fz, fx));
      tmp.m2.compose(tmp.p.set(x, y, z), tmp.q2, tmp.s.set(len, 1, wid));
      disc.setMatrixAt(nd++, tmp.m2);
      if (inOpen(x, z)) {
        tmp.q2.setFromAxisAngle(UP, -shadowAngle);
        tmp.m2.compose(tmp.p.set(x, y + 0.01, z), tmp.q2, tmp.s.set(h * SHADOW_RUN, 1, wid * 0.72));
        strip.setMatrixAt(ns++, tmp.m2);
      }
    };

    // ── sprayer ──
    const sp = trackAt(sprayer, t);
    const sTr = loopAt(sprayer.path, sp.s), sTl = loopAt(sprayer.path, sp.s - TRAILER_L.spray);
    place(sTr.x, sTr.z, sTr.fx, sTr.fz);
    r.tractor.current!.setMatrixAt(0, tmp.m);
    const { rear: Rw, front: Fw, wheelbase: WB } = TRACTOR;
    for (const s of [-1, 1]) {
      wheel(0, Rw.r, Rw.w, s * Rw.z, sp.s);
      wheel(WB, Fw.r, Fw.w, s * Fw.z, sp.s);
    }
    // the beacon
    tmp.p.set(-0.1, 2.28, 0.3).applyMatrix4(tmp.m);
    boxes.push({ m: new THREE.Matrix4().makeTranslation(tmp.p.x, tmp.p.y, tmp.p.z).multiply(new THREE.Matrix4().makeScale(0.1, 0.12, 0.1)), c: Math.cos(t * 6.3) > 0.7 ? "#ffb347" : "#7a4a10" });
    shadow(sTr.x + sTr.fx * 0.8, sTr.z + sTr.fz * 0.8, sTr.fx, sTr.fz, 3.9, 2, 2.2);
    place(sTl.x, sTl.z, sTl.fx, sTl.fz);
    r.sprayer.current!.matrix.copy(tmp.m);
    r.sprayer.current!.matrixWorld.copy(tmp.m);
    const SW = SPRAYER.wheel;
    for (const s of [-1, 1]) wheel(0, SW.r, SW.w, s * SW.z, sp.s - TRAILER_L.spray);
    shadow(sTl.x - sTl.fx * 0.3, sTl.z - sTl.fz * 0.3, sTl.fx, sTl.fz, 3.2, 2, 1.7);
    // the fan, seen spinning close up behind its grille
    if (sp.working) {
      for (const k of [0, 1]) {
        tmp.p.set(SPRAYER.fanX + 0.2, 1.08, 0);
        tmp.q2.setFromAxisAngle(tmp.xAxis, t * 28 + (k * Math.PI) / 2);
        tmp.m2.compose(tmp.p, tmp.q2, tmp.s.set(0.04, 1.3, 0.14)).premultiply(tmp.m);
        boxes.push({ m: tmp.m2.clone(), c: "#3a3f43" });
      }
    }
    orch.gate[EMIT.spray] += ((sp.working ? 1 : 0) - orch.gate[EMIT.spray]) * 0.06;
    emitPos[EMIT.spray].set(sTl.x + sTl.fx * SPRAYER.fanX, groundAt(sTl.x, sTl.z), sTl.z + sTl.fz * SPRAYER.fanX);
    emitFwd[EMIT.spray].set(sTl.fx, 0, sTl.fz, sp.v);

    // ── the mowers ──
    const mowing = (track: typeof mower, mesh: THREE.Mesh, index: number, offset: number) => {
      const mw = trackAt(track, t + offset);
      const mTr = loopAt(track.path, mw.s);
      place(mTr.x, mTr.z, mTr.fx, mTr.fz);
      r.tractor.current!.setMatrixAt(index, tmp.m);
      mesh.matrix.copy(tmp.m);
      mesh.matrixWorld.copy(tmp.m);
      for (const s of [-1, 1]) {
        wheel(0, Rw.r, Rw.w, s * Rw.z, mw.s);
        wheel(WB, Fw.r, Fw.w, s * Fw.z, mw.s);
      }
      tmp.p.set(-0.1, 2.28, 0.3).applyMatrix4(tmp.m);
      boxes.push({ m: new THREE.Matrix4().makeTranslation(tmp.p.x, tmp.p.y, tmp.p.z).multiply(new THREE.Matrix4().makeScale(0.1, 0.12, 0.1)), c: Math.cos(t * 6.3 + 2) > 0.7 ? "#ffb347" : "#7a4a10" });
      shadow(mTr.x + mTr.fx * 0.2, mTr.z + mTr.fz * 0.2, mTr.fx, mTr.fz, 5, 2.1, 2.2);
      return { mw, mTr };
    };
    mowing(mowerSouth, r.mowerSouth.current!, 3, 90);
    const { mw, mTr } = mowing(mower, r.mower.current!, 1, 0);
    orch.gate[EMIT.mow] += ((mw.working ? 1 : 0) - orch.gate[EMIT.mow]) * 0.08;
    emitPos[EMIT.mow].set(mTr.x - mTr.fx * 1.7, groundAt(mTr.x, mTr.z), mTr.z - mTr.fz * 1.7);
    emitFwd[EMIT.mow].set(mTr.fx, 0, mTr.fz, mw.v);

    // ── bin tractor and trailer ──
    const tc = ((t % binRound.T) + binRound.T) % binRound.T;
    const bsv = binRound.sched.at(tc);
    const bTr = loopAt(binRound.path, bsv.s), bTl = loopAt(binRound.path, bsv.s - TRAILER_L.bins);
    place(bTr.x, bTr.z, bTr.fx, bTr.fz);
    r.tractor.current!.setMatrixAt(2, tmp.m);
    for (const s of [-1, 1]) {
      wheel(0, Rw.r, Rw.w, s * Rw.z, bsv.s);
      wheel(WB, Fw.r, Fw.w, s * Fw.z, bsv.s);
    }
    shadow(bTr.x + bTr.fx * 0.8, bTr.z + bTr.fz * 0.8, bTr.fx, bTr.fz, 3.9, 2, 2.2);
    place(bTl.x, bTl.z, bTl.fx, bTl.fz);
    r.binT.current!.matrix.copy(tmp.m);
    r.binT.current!.matrixWorld.copy(tmp.m);
    const BW = BIN_TRAILER.wheel;
    for (const s of [-1, 1]) wheel(0, BW.r, BW.w, s * BW.z, bsv.s);
    shadow(bTl.x, bTl.z, bTl.fx, bTl.fz, 3.4, 1.9, 1.5);

    // ── forklift ──
    const f = forkAt(t);
    const ffx = Math.cos(f.h), ffz = Math.sin(f.h);
    place(f.x, f.z, ffx, ffz);
    const forkM = tmp.m.clone();
    r.fork.current!.matrix.copy(forkM);
    r.fork.current!.matrixWorld.copy(forkM);
    const roll = f.x * ffx + f.z * ffz;
    for (const s of [-1, 1]) {
      wheel(FORK.front.x, FORK.front.r, FORK.front.w, s * FORK.front.z, roll);
      wheel(FORK.rear.x, FORK.rear.r, FORK.rear.w, s * FORK.rear.z, roll);
    }
    const fx0 = f.x, fz0 = f.z, gf = groundAt(fx0, fz0);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-ffz, ffx));
    const carriage = (lx: number, y: number, lz: number, sx: number, sy: number, sz: number, c: string) => {
      const px = fx0 + ffx * lx - ffz * lz, pz = fz0 + ffz * lx + ffx * lz;
      boxes.push({ m: new THREE.Matrix4().compose(V(px, gf + y, pz), q, V(sx, sy, sz)), c });
    };
    const y0 = f.lift;
    carriage(FORK.mastX + 0.09, y0 + 0.28, 0, 0.05, 0.62, 0.8, "#2a2c2f");
    for (const s of [-1, 1]) carriage(FORK_REACH, y0 + 0.02, s * 0.28, 1.15, 0.04, 0.1, "#2a2c2f");
    shadow(f.x - ffx * 0.8, f.z - ffz * 0.8, ffx, ffz, 3, 1.5, 2.1);

    // ── platform ──
    const pl = platformAt(t);
    place(pl.x, pl.z, 0, -1);
    r.platform.current!.matrix.copy(tmp.m);
    r.platform.current!.matrixWorld.copy(tmp.m);
    for (const x of PLATFORM.axles) for (const s of [-1, 1]) wheel(x, PLATFORM.wheel.r, PLATFORM.wheel.w, s * PLATFORM.z, pl.moved * (Math.floor(pl.moved / 19) % 2 ? -1 : 1));
    shadow(pl.x, pl.z, 0, -1, 3.8, 1.8, 2);

    // ── bins ──
    binsAt(t, bTl, f, tmpBins);
    const binM = r.bin.current!, fruit = r.fruit.current!;
    let nf = 0;
    const gb = groundAt(-124, -45);
    for (const b of tmpBins) {
      const y = gb + b.y;
      tmp.q2.setFromAxisAngle(UP, b.yaw);
      tmp.m2.compose(tmp.p.set(b.x, y, b.z), tmp.q2, tmp.s.set(1, 1, 1));
      binM.setMatrixAt(STATIC_BINS + nb++, tmp.m2);
      if (b.fill > 0.03) {
        tmp.m2.compose(tmp.p.set(b.x, y + 0.12 + b.fill * (BIN.h - 0.2), b.z), tmp.q2, tmp.s);
        fruit.setMatrixAt(nf++, tmp.m2);
      }
      if (b.arm) {
        // the side-loader's arm: from the head of its pillar to the bin it is swinging
        const head = V(bTl.x - bTl.fz * 0.7, gb + 2, bTl.z + bTl.fx * 0.7);
        boxes.push({ m: bar(head, V(b.x, y + 0.75, b.z), 0.07), c: "#e2dac7" });
      }
    }
    binM.count = STATIC_BINS + nb;
    fruit.count = nf;
    binM.instanceMatrix.needsUpdate = true;
    fruit.instanceMatrix.needsUpdate = true;

    // ── everybody on foot ──
    const dist = Math.hypot(Math.max(lot.x0 - camera.position.x, 0, camera.position.x - lot.x1), Math.max(lot.z0 - camera.position.z, 0, camera.position.z - lot.z1), camera.position.y);
    const close = dist < 110;
    const far = r.far.current!;
    const counts = [0, 0, 0];
    const meshes = [r.p0.current!, r.p1.current!, r.p2.current!];
    FOLK.forEach((p, i) => {
      const w = p.at(t);
      tmp.q2.setFromAxisAngle(UP, w.yaw);
      tmp.m2.compose(tmp.p.set(w.x, w.y, w.z), tmp.q2, tmp.s.set(1, 1, 1));
      if (close) meshes[p.kind].setMatrixAt(counts[p.kind]++, tmp.m2);
      else far.setMatrixAt(i, tmp.m2);
    });
    far.count = close ? 0 : FOLK.length;
    if (!close) far.instanceMatrix.needsUpdate = true;
    meshes.forEach((m, i) => {
      m.count = counts[i];
      m.instanceMatrix.needsUpdate = true;
    });

    // ── write-out ──
    wheelMesh.count = nw;
    wheelMesh.instanceMatrix.needsUpdate = true;
    disc.count = nd;
    disc.instanceMatrix.needsUpdate = true;
    strip.count = ns;
    strip.instanceMatrix.needsUpdate = true;
    r.tractor.current!.instanceMatrix.needsUpdate = true;
    boxes.forEach((b, i) => {
      boxM.setMatrixAt(i, b.m);
      boxM.setColorAt(i, tmp.c.set(b.c));
    });
    boxM.count = boxes.length;
    boxM.instanceMatrix.needsUpdate = true;
    if (boxM.instanceColor) boxM.instanceColor.needsUpdate = true;
  });

  const seedColor = (m: THREE.InstancedMesh | null) => {
    if (m && !m.instanceColor) m.setColorAt(0, tmp.c.set("#ffffff"));
  };
  const still = { matrixAutoUpdate: false, frustumCulled: false } as const;
  return (
    <group name="or-movers">
      <instancedMesh ref={r.tractor} args={[geos.tractor, mats.body, 4]} receiveShadow />
      <instancedMesh ref={r.wheel} args={[geos.wheel, mats.body, 36]} receiveShadow />
      <mesh ref={r.sprayer} geometry={geos.sprayer} material={mats.body} {...still} receiveShadow />
      <mesh ref={r.mower} geometry={geos.mower} material={mats.body} {...still} receiveShadow />
      <mesh ref={r.mowerSouth} geometry={geos.mower} material={mats.body} {...still} receiveShadow />
      <mesh ref={r.binT} geometry={geos.binT} material={mats.body} {...still} receiveShadow />
      <mesh ref={r.fork} geometry={geos.fork} material={mats.body} {...still} receiveShadow />
      <mesh ref={r.platform} geometry={geos.platform} material={mats.body} {...still} receiveShadow />
      <instancedMesh ref={r.bin} args={[geos.bin, mats.bin, STATIC_BINS + 12]} receiveShadow castShadow={false} />
      <instancedMesh ref={r.fruit} args={[geos.fruit, mats.fruit, 12]} />
      <instancedMesh ref={(m) => { r.box.current = m; seedColor(m); }} args={[geos.box, mats.box, 26]} />
      <instancedMesh ref={r.disc} args={[geos.disc, mats.disc, 14]} renderOrder={1} />
      <instancedMesh ref={r.strip} args={[geos.strip, mats.strip, 14]} renderOrder={1} />
      <instancedMesh ref={r.far} args={[geos.far, mats.far, FOLK.length]} />
      <instancedMesh ref={r.p0} args={[geos.people[0], peopleMaterial(), FOLK.length]} />
      <instancedMesh ref={r.p1} args={[geos.people[1], peopleMaterial(), FOLK.length]} />
      <instancedMesh ref={r.p2} args={[geos.people[2], peopleMaterial(), FOLK.length]} />
    </group>
  );
}


/** Mist off the fan, grass off the flail: see Puffs. */
export function machinePuffs(low: boolean) {
  const r = (a: number, b: number) => a + wr() * (b - a);
  const out = [];
  // a veil, not a cloud: many faint puffs at every speed outward, long-lived so they trail far behind along the row and drift off
  for (let i = 0; i < (low ? 90 : 170); i++) {
    const s = i % 2 ? 1 : -1;
    out.push({ e: EMIT.spray, o: [s * 0.5, r(0.5, 2.2), 0], v: [s * r(0.3, 4.2), r(0.5, 1.8), r(-0.4, 0.2)], life: r(6, 11), s0: 1, s1: r(4, 7), wind: 0.55, alpha: 0.075, tone: 0 });
  }
  for (let i = 0; i < (low ? 22 : 40); i++) {
    const s = i % 2 ? 1 : -1;
    out.push({ e: EMIT.mow, o: [s * r(0, 0.8), 0.25, 0], v: [s * r(0.2, 1.2), r(0.3, 0.9), r(-0.8, -0.1)], life: r(1.4, 2.6), s0: 0.4, s1: 1.8, wind: 0.5, alpha: 0.24, tone: 1 });
  }
  return out;
}
