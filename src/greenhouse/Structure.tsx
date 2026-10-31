import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { slabM } from "../kit/build";
import { bar, V } from "../kit/geo";
import { siteMaterials } from "../kit/site";
import { filmMaterial } from "./film";
import { Bars, Near, type Builders } from "../kit/scene";
import { aisle, archY, fanWallSlots, FINE_DETAIL, house, pad, partitionX, roofY, spanX, ventT, yard } from "./layout";

// The house itself, the way Iranian builders make a commercial multi-span: galvanised steel
// columns on a 1 m concrete knee wall, gutters carrying gothic arches at 2 m centres (every other
// one a trussed main arch), purlins along the roof, clear UV film over the roof and polycarbonate
// on the walls. Steel members are one instanced mesh of open four-sided tubes; everything else is
// merged by finish, so the whole shell is a handful of draw calls.

const { x0, x1, z0, z1, spans, span, bays, bay, gutter, ridge, y: Y, knee } = house;
export const ARCH_SEGS = 6;

/** The arch's points across a span from its left gutter to its right one. */
export function archPoints(s: number, segs = ARCH_SEGS) {
  const xl = spanX(s), half = span / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i <= segs; i++) pts.push([xl + (half * i) / segs, archY(i / segs)]);
  for (let i = segs - 1; i >= 0; i--) pts.push([xl + span - (half * i) / segs, archY(i / segs)]);
  return pts;
}

function steel() {
  const out: THREE.Matrix4[] = [];
  const P = (x: number, y: number, z: number) => V(x, y + Y, z);
  const add = (a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) => out.push(bar(a, b, w, h));

  // gutter lines: columns every bay, the gutter channel itself is a long member
  for (let s = 0; s <= spans; s++) {
    const x = spanX(s);
    for (let b = 0; b <= bays; b++) {
      const z = z0 + b * bay;
      add(P(x, 0, z), P(x, gutter - 0.1, z), 0.11);
    }
    add(P(x, gutter - 0.08, z0), P(x, gutter - 0.08, z1), 0.3, 0.16);
  }
  for (let s = 0; s < spans; s++) {
    const xl = spanX(s), xr = xl + span, xm = xl + span / 2;
    const main = archPoints(s);
    const light = archPoints(s, 3);
    for (let k = 0; k <= bays * 2; k++) {
      const z = z0 + (k * bay) / 2;
      const pts = k % 2 ? light : main;
      for (let i = 0; i < pts.length - 1; i++) add(P(pts[i][0], pts[i][1], z), P(pts[i + 1][0], pts[i + 1][1], z), k % 2 ? 0.05 : 0.07);
      if (k % 2) continue;
      // the main truss: tie at gutter height (it will carry the crop wires), king post and struts
      const ty = gutter - 0.3;
      add(P(xl, ty, z), P(xr, ty, z), 0.07);
      add(P(xm, ty, z), P(xm, ridge, z), 0.05);
      add(P(xl + span * 0.25, ty, z), P(xm - span * 0.1, archY(0.8), z), 0.045);
      add(P(xr - span * 0.25, ty, z), P(xm + span * 0.1, archY(0.8), z), 0.045);
    }
    // purlins along the roof: the ridge, and two down each side
    add(P(xm, ridge + 0.02, z0), P(xm, ridge + 0.02, z1), 0.09);
    // (the east slope's upper one would run through the roof vents' opening)
    for (const t of [0.34, 0.68]) {
      const dx = (t * span) / 2;
      add(P(xl + dx, archY(t) + 0.02, z0), P(xl + dx, archY(t) + 0.02, z1), 0.055);
      if (t < ventT) add(P(xr - dx, archY(t) + 0.02, z0), P(xr - dx, archY(t) + 0.02, z1), 0.055);
    }
    // the vents' sill: where the opening stops on the east slope
    {
      const dx = (ventT * span) / 2;
      add(P(xr - dx, archY(ventT) + 0.02, z0), P(xr - dx, archY(ventT) + 0.02, z1), 0.07);
    }
    // gable posts: at each fan slot's edge, up to the arch
    for (const z of [z0, z1])
      for (let k = 1; k < 3; k++) {
        const x = xl + (span * k) / 3;
        add(P(x, 0, z), P(x, roofY(x), z), 0.08);
      }
    // gable rails around the fan and pad openings
    for (const z of [z0, z1])
      for (const y of [knee, 3.2]) add(P(xl, y, z), P(xr, y, z), 0.07);
  }
  // side walls: girts at the knee, at mid height and under the gutter
  for (const x of [x0, x1]) for (const y of [knee, 3.6, gutter - 0.3]) add(P(x, y, z0), P(x, y, z1), 0.07);
  // the partition: rails along it
  for (const y of [knee, 3.6]) add(P(partitionX, y, z0), P(partitionX, y, z1), 0.06);
  // wind bracing, crossed in the corner bays of both side walls and the two end spans of the roof
  for (const x of [x0, x1])
    for (const b of [0, bays - 1]) {
      const za = z0 + b * bay, zb = za + bay;
      add(P(x, knee, za), P(x, gutter - 0.3, zb), 0.04);
      add(P(x, gutter - 0.3, za), P(x, knee, zb), 0.04);
    }
  for (const s of [0, spans - 1])
    for (const b of [0, bays - 1]) {
      const za = z0 + b * bay, zb = za + bay, xa = spanX(s), xm = xa + span / 2;
      add(P(xa, gutter, za), P(xm, ridge, zb), 0.035);
      add(P(xm, ridge, za), P(xa, gutter, zb), 0.035);
    }
  return out;
}

/** A flat surface from corner a along u and v, as two triangles (normal toward u × v). */
function quad(a: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3) {
  const b = a.clone().add(u), c = b.clone().add(v), d = a.clone().add(v);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()], 3));
  g.computeVertexNormals();
  return g;
}

/** The film over the roof: each slope a smooth strip of the arch along the house. */
function filmGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const segs = ARCH_SEGS;
  for (let s = 0; s < spans; s++) {
    const pts = archPoints(s, segs);
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    pts.forEach(([x, y], i) => {
      // the normal of the curve; split at the ridge, where the arch has its point
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const n = V(-(next[1] - prev[1]), next[0] - prev[0], 0).normalize();
      pos.push(x, y + Y, z0, x, y + Y, z1);
      nor.push(n.x, n.y, 0, n.x, n.y, 0);
    });
    for (let i = 0; i < pts.length - 1; i++) {
      // the east slope's top half is left open: the roof vents close it (see Vents)
      if (i >= segs && i < segs + Math.round((1 - ventT) * segs)) continue;
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    parts.push(g.toNonIndexed());
  }
  return mergeGeometries(parts);
}

/** Polycarbonate: side walls and partition above the knee, the gables (each arch filled in down to the wall rail). */
function wallGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const d = z1 - z0;
  for (const x of [x0, x1, partitionX]) {
    const lo = x === partitionX ? 0.1 : knee;
    parts.push(quad(V(x, Y + lo, z0), V(0, 0, d), V(0, gutter - lo, 0)));
  }
  const top = 3.2; // the gables' fan and pad band stays open (the machines fill it)
  for (const z of [z0, z1]) {
    for (let s = 0; s < spans; s++) {
      const xl = spanX(s);
      parts.push(quad(V(xl, Y + top, z), V(span, 0, 0), V(0, gutter - top, 0)));
      const pts = archPoints(s);
      const cx = xl + span / 2;
      const pos: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) pos.push(cx, gutter + Y, z, pts[i][0], pts[i][1] + Y, z, pts[i + 1][0], pts[i + 1][1] + Y, z);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
  }
  // the band between the knee and the fans' head rail, on the front gable: glazed behind the fans
  parts.push(quad(V(x0, Y + knee, z1), V(x1 - x0, 0, 0), V(0, top - knee, 0)));
  return mergeGeometries(parts);
}

/** The solid parts of the shell: knee wall and the concrete of the aisle and yard. */
export function buildStructure({ p, flat }: Builders, yardLen = yard.z1 - yard.z0) {
  const t = 0.2, foot = -0.5;
  const { doors } = fanWallSlots();
  // knee wall: side walls whole, back gable lower (the pad opening starts above it), front gable broken by the doors
  p.add("concrete", slabM(x0 - t, x0 + t, foot, Y + knee, z0, z1), slabM(x1 - t, x1 + t, foot, Y + knee, z0, z1));
  p.add("concrete", slabM(x0 - t, x1 + t, foot, Y + pad.y0, z0 - t, z0 + t));
  const doorHalf = 1.5;
  let from = x0 - t;
  for (const d of doors) {
    p.add("concrete", slabM(from, d - doorHalf, foot, Y + knee, z1 - t, z1 + t));
    from = d + doorHalf;
  }
  p.add("concrete", slabM(from, x1 + t, foot, Y + knee, z1 - t, z1 + t));
  // concrete: the cross aisle inside, the central yard, the strip the fans discharge across
  // (flat on the ground: they only receive shadow, or this low sun streaks them with their own)
  flat.add("concrete", slabM(x0 + t, x1 - t, foot, Y + 0.06, aisle.z0, aisle.z1));
  if (yardLen > 0) flat.add("concrete", slabM(yard.x0, yard.x1, foot, Y + 0.05, yard.z0 + t, yard.z0 + yardLen));
  flat.add("concrete", slabM(x0 - t, yard.x0, foot, Y + 0.04, z1 + t, z1 + 4));
  flat.add("concrete", slabM(yard.x1, x1 + t, foot, Y + 0.04, z1 + t, z1 + 4));
}

export function Structure() {
  const members = useMemo(steel, []);
  const film = useMemo(filmGeometry, []);
  const walls = useMemo(wallGeometry, []);
  const sm = siteMaterials();
  const mats = useMemo(
    () => ({
      film: filmMaterial(0.06, 0.32),
      poly: filmMaterial(0.16, 0.5),
      floor: new THREE.MeshStandardMaterial({ color: "#d9dad2", roughness: 0.82 }),
    }),
    [],
  );

  return (
    <group name="gh-structure">
      {/* white ground cover over the whole floor */}
      <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2, Y + 0.03, (z0 + z1) / 2]} material={mats.floor} receiveShadow>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
      </mesh>
      <Near rect={house} r={FINE_DETAIL}>
        <Bars list={members} material={sm.galv} castShadow />
      </Near>
      <mesh geometry={walls} material={mats.poly} renderOrder={2} />
      <mesh geometry={film} material={mats.film} renderOrder={3} />
    </group>
  );
}
