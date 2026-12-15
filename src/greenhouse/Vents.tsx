import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bar, box3, plain, tube, V } from "../kit/geo";
import { siteMaterials } from "../kit/site";
import { gh } from "./climate";
import { filmMaterial } from "./film";
import { Bars, Near, pivoted, rotPatch } from "../kit/scene";
import { archY, FINE_DETAIL, house, spanX, ventT } from "./layout";

// The roof vents, the way a film multi-span does them: on every arch's sheltered (east) slope, a
// row of film-covered frames hinged at the ridge, one to a bay, closing the opening left in the
// film. A gear-motor on each span turns a torque tube along the roof; a pinion at every truss
// drives a toothed rack straight up against the frame's sill. An insect net stays in the opening.
// Each compartment's vents are two sections, its west and its east four spans, each turned by its
// own Variable Drive Controller (smart/Network.tsx), about 35° at most; they are the machine you can
// read best from the hero view.

const { z0, spans, bays, bay, span, ridge, y: Y } = house;
const SEGS = 3;
/** A span's vent section: compartment × 2, then its west (0) or east (1) four spans. */
export const ventSection = (s: number) => (s < 8 ? 0 : 2) + ((s % 8) < 4 ? 0 : 1);

/** The arch from the ridge down to the sill, x offsets from the ridge. */
function slope() {
  const half = span / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i <= SEGS; i++) {
    const t = 1 - ((1 - ventT) * i) / SEGS;
    pts.push([half * (1 - t), archY(t)]);
  }
  return pts;
}

function flaps() {
  const film: THREE.BufferGeometry[] = [], frame: THREE.BufferGeometry[] = [];
  const pts = slope();
  for (let s = 0; s < spans; s++) {
    const xm = spanX(s) + span / 2, comp = ventSection(s);
    const hy = ridge + Y;
    for (let b = 0; b < bays; b++) {
      const za = z0 + b * bay + 0.03, zb = za + bay - 0.06;
      const pos: number[] = [], nor: number[] = [];
      for (let i = 0; i < SEGS; i++) {
        const [xa, ya] = pts[i], [xb, yb] = pts[i + 1];
        const n = V(yb - ya, xb - xa, 0).normalize();
        if (n.y < 0) n.negate();
        const A = [xm + xa, ya + Y + 0.05], B = [xm + xb, yb + Y + 0.05];
        pos.push(A[0], A[1], za, A[0], A[1], zb, B[0], B[1], zb, A[0], A[1], za, B[0], B[1], zb, B[0], B[1], za);
        for (let k = 0; k < 6; k++) nor.push(n.x, n.y, 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      film.push(pivoted(g, xm, hy, 0, comp));
      // the frame: sill, ridge rail and two sides
      const sill = pts[SEGS];
      const addBar = (a: THREE.Vector3, c: THREE.Vector3, w: number) => frame.push(pivoted(tube(a, c, w, 4), xm, hy, 0, comp));
      addBar(V(xm + sill[0], sill[1] + Y + 0.05, za), V(xm + sill[0], sill[1] + Y + 0.05, zb), 0.035);
      for (const z of [za, zb]) for (let i = 0; i < SEGS; i++) addBar(V(xm + pts[i][0], pts[i][1] + Y + 0.05, z), V(xm + pts[i + 1][0], pts[i + 1][1] + Y + 0.05, z), 0.022);
    }
  }
  return { film: mergeGeometries(film), frame: mergeGeometries(frame) };
}

/** The insect net across each opening, just under the vents. */
function netGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const pts = slope();
  const d = house.z1 - z0;
  for (let s = 0; s < spans; s++) {
    const xm = spanX(s) + span / 2;
    const pos: number[] = [];
    for (let i = 0; i < SEGS; i++) {
      const A = [xm + pts[i][0], pts[i][1] + Y - 0.03], B = [xm + pts[i + 1][0], pts[i + 1][1] + Y - 0.03];
      pos.push(A[0], A[1], z0, A[0], A[1], z0 + d, B[0], B[1], z0 + d, A[0], A[1], z0, B[0], B[1], z0 + d, B[0], B[1], z0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push(plain(g));
  }
  return mergeGeometries(parts);
}

/** The racks: each rises with its compartment's vents. */
function racks() {
  const parts: THREE.BufferGeometry[] = [];
  const sill = (ventT * span) / 2;
  const LEN = 1.7;
  const topY = archY(ventT) + Y - 0.02;
  for (let s = 0; s < spans; s++) {
    const x = spanX(s) + span - sill, comp = ventSection(s);
    for (let b = 0; b <= bays; b += 2) {
      const z = Math.min(z0 + b * bay + 0.3, house.z1 - 0.3);
      const rack = box3(x - 0.012, x + 0.012, topY - LEN, topY, z - 0.02, z + 0.02);
      parts.push(pivoted(rack, x, topY - LEN, z, comp));
    }
  }
  return mergeGeometries(parts);
}

/** Torque tubes, pinion boxes, motors: everything that stays put. */
function drives() {
  const list: THREE.Matrix4[] = [];
  const motor: THREE.BufferGeometry[] = [];
  const sill = (ventT * span) / 2;
  const y = archY(ventT) + Y - 1.74;
  for (let s = 0; s < spans; s++) {
    const x = spanX(s) + span - sill;
    list.push(bar(V(x + 0.05, y, z0), V(x + 0.05, y, house.z1), 0.05));
    for (let b = 0; b <= bays; b += 2) {
      const z = Math.min(z0 + b * bay + 0.3, house.z1 - 0.3);
      motor.push(plain(box3(x - 0.05, x + 0.11, y - 0.08, y + 0.1, z - 0.06, z + 0.06)));
    }
    // the gear-motor at mid length, orange so the fitters can find it
    const zm = (z0 + house.z1) / 2 + 2;
    motor.push(plain(tube(V(x + 0.05, y - 0.14, zm), V(x + 0.05, y - 0.5, zm), 0.09, 10)));
    motor.push(plain(box3(x - 0.08, x + 0.18, y - 0.14, y + 0.08, zm - 0.12, zm + 0.12)));
  }
  return { list, motor: mergeGeometries(motor) };
}

/** Horizontal circulation fans, hung from the trusses: they turn over the air when the vents are open. */
function hafGeometry() {
  const fixed: THREE.BufferGeometry[] = [], turn: THREE.BufferGeometry[] = [];
  const R = 0.3;
  for (let s = 0; s < spans; s++) {
    const comp = s < 8 ? 0 : 1;
    for (const zf of [0.2, 0.5, 0.8]) {
      const x = spanX(s) + span * (s % 2 ? 0.3 : 0.7), z = z0 + (house.z1 - z0) * zf, y = Y + 5.0;
      fixed.push(plain(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.22, 16, 1, true).rotateX(Math.PI / 2).translate(x, y, z)));
      fixed.push(plain(tube(V(x, y, z - 0.18), V(x, y, z + 0.02), 0.075, 8)));
      fixed.push(plain(tube(V(x, y + R, z), V(x, Y + house.gutter - 0.3, z), 0.012, 4)));
      for (let k = 0; k < 4; k++) turn.push(pivoted(new THREE.BoxGeometry(0.12, R - 0.06, 0.01).rotateY(0.45).translate(0, (R + 0.04) / 2, 0).rotateZ((k * Math.PI) / 2).translate(x, y, z + 0.06), x, y, z, comp));
    }
  }
  return { fixed: mergeGeometries(fixed), turn: mergeGeometries(turn) };
}

export function Vents() {
  const { film, frame } = useMemo(flaps, []);
  const net = useMemo(netGeometry, []);
  const rackGeo = useMemo(racks, []);
  const drive = useMemo(drives, []);
  const haf = useMemo(hafGeometry, []);
  const sm = siteMaterials();
  const mats = useMemo(() => {
    const lift = new THREE.MeshStandardMaterial({ color: "#9aa0a3", metalness: 0.6, roughness: 0.4 });
    lift.onBeforeCompile = (sh) => {
      sh.uniforms.uLift = { value: gh.ventLift };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aGroup;\nattribute vec3 aPivot;\nuniform float uLift[4];")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y += uLift[int(aGroup + 0.5)];");
    };
    lift.customProgramCacheKey = () => "gh-rack";
    return {
      flap: rotPatch(filmMaterial(0.38, 0.66), "z", gh.ventAngle, "vent"),
      frame: rotPatch(new THREE.MeshStandardMaterial({ color: "#c2c7ca", metalness: 0.6, roughness: 0.42 }), "z", gh.ventAngle, "vent"),
      net: new THREE.MeshStandardMaterial({ color: "#3b3f42", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.85 }),
      lift,
      motor: new THREE.MeshStandardMaterial({ color: "#d4691b", metalness: 0.25, roughness: 0.5 }),
      hafTurn: rotPatch(new THREE.MeshStandardMaterial({ color: "#6d7275", metalness: 0.4, roughness: 0.45 }), "z", gh.hafAngle, "haf"),
    };
  }, []);
  const rect = { x0: house.x0, x1: house.x1, z0: house.z0, z1: house.z1 };
  return (
    <group name="gh-vents">
      <Near rect={house} r={FINE_DETAIL}>
        <mesh geometry={frame} material={mats.frame} frustumCulled={false} />
      </Near>
      <mesh geometry={film} material={mats.flap} renderOrder={3} frustumCulled={false} />
      <Near rect={rect} r={140}>
        <mesh geometry={net} material={mats.net} renderOrder={2} />
      </Near>
      <Near rect={rect} r={95}>
        <mesh geometry={rackGeo} material={mats.lift} frustumCulled={false} />
        <mesh geometry={drive.motor} material={mats.motor} />
        <Bars list={drive.list} material={sm.galvDark} />
        <mesh geometry={haf.fixed} material={sm.galvDark} />
        <mesh geometry={haf.turn} material={mats.hafTurn} frustumCulled={false} />
      </Near>
    </group>
  );
}
