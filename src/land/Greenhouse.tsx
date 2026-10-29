import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { heightAt } from "./terrain";
import { rng } from "./Wheat";

// A wide-span glass greenhouse in the middle of the lot: six steep glass gables, 14 m each,
// with their ridges running toward the camera so the gable fronts face the hero view. Frame members are instanced boxes;
// the glass is one transparent, reflective skin; tomato rows stand inside.

export const greenhouse = {
  center: [2, -98] as [number, number],
  /** across the view (x) and away from the camera (z) */
  width: 84,
  depth: 60,
  span: 14,
  bay: 6,
  eave: 5.5,
  /** roof pitch about 32° */
  ridge: 9.9,
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Box from a to b (thickness w), as an instance matrix. */
function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
  const d = b.clone().sub(a);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(w, len, h));
}

function frame() {
  const { width: W, depth: D, span, bay, eave, ridge } = greenhouse;
  const spans = Math.round(W / span);
  const bays = Math.round(D / bay);
  const out: THREE.Matrix4[] = [];
  for (let s = 0; s <= spans; s++) {
    const x = -W / 2 + s * span;
    out.push(bar(V(x, eave, -D / 2), V(x, eave, D / 2), 0.22, 0.16)); // gutter
    for (let b = 0; b <= bays; b++) {
      const z = -D / 2 + (b * D) / bays;
      out.push(bar(V(x, 0, z), V(x, eave, z), 0.16)); // post at every gutter line
    }
  }
  for (let s = 0; s < spans; s++) {
    const x0 = -W / 2 + s * span, xm = x0 + span / 2, x1 = x0 + span;
    out.push(bar(V(xm, ridge, -D / 2), V(xm, ridge, D / 2), 0.08)); // ridge
    for (let b = 0; b <= bays; b++) {
      const z = -D / 2 + (b * D) / bays;
      out.push(bar(V(x0, eave, z), V(xm, ridge, z), 0.09), bar(V(xm, ridge, z), V(x1, eave, z), 0.09)); // rafters
      // truss under each rafter pair: tie beam, king post and two struts
      out.push(bar(V(x0, eave - 0.3, z), V(x1, eave - 0.3, z), 0.07));
      out.push(bar(V(xm, eave - 0.3, z), V(xm, ridge, z), 0.06));
      out.push(bar(V(x0 + span * 0.25, eave - 0.3, z), V(xm - span * 0.08, ridge - 0.6, z), 0.05));
      out.push(bar(V(x1 - span * 0.25, eave - 0.3, z), V(xm + span * 0.08, ridge - 0.6, z), 0.05));
    }
    // glazing bars running along each slope, every 1.75 m up the roof
    for (let k = 1; k < 4; k++) {
      const t = k / 4;
      for (const [xa, xb] of [
        [x0, xm],
        [x1, xm],
      ]) {
        const x = xa + (xb - xa) * t, y = eave + (ridge - eave) * t;
        out.push(bar(V(x, y, -D / 2), V(x, y, D / 2), 0.05));
      }
    }
  }
  // wall girts
  for (const y of [1.0, eave - 0.1]) {
    out.push(bar(V(-W / 2, y, -D / 2), V(W / 2, y, -D / 2), 0.07), bar(V(-W / 2, y, D / 2), V(W / 2, y, D / 2), 0.07));
    out.push(bar(V(-W / 2, y, -D / 2), V(-W / 2, y, D / 2), 0.07), bar(V(W / 2, y, -D / 2), V(W / 2, y, D / 2), 0.07));
  }
  return out;
}

/** Walls, gables (one triangle per span) and roof slopes as one glass skin. */
function glassGeometry() {
  const { width: W, depth: D, span, eave, ridge } = greenhouse;
  const spans = Math.round(W / span);
  const parts: THREE.BufferGeometry[] = [];
  const side = new THREE.PlaneGeometry(D, eave).rotateY(Math.PI / 2);
  parts.push(side.clone().translate(-W / 2, eave / 2, 0), side.clone().translate(W / 2, eave / 2, 0));
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0);
  shape.lineTo(W / 2, 0);
  for (let s = spans; s > 0; s--) {
    const x1 = -W / 2 + s * span;
    shape.lineTo(x1, eave);
    shape.lineTo(x1 - span / 2, ridge);
  }
  shape.lineTo(-W / 2, eave);
  shape.closePath();
  const gable = new THREE.ShapeGeometry(shape);
  parts.push(gable.clone().translate(0, 0, D / 2), gable.clone().translate(0, 0, -D / 2));
  const rise = ridge - eave, half = span / 2, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (let s = 0; s < spans; s++) {
    const x0 = -W / 2 + s * span;
    const pane = new THREE.PlaneGeometry(slope, D).rotateX(-Math.PI / 2);
    parts.push(pane.clone().rotateZ(ang).translate(x0 + half / 2, (eave + ridge) / 2, 0));
    parts.push(pane.clone().rotateZ(-ang).translate(x0 + half * 1.5, (eave + ridge) / 2, 0));
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

/** Roof vents: a window on one slope of every other span, hinged at the ridge and propped open. */
function ventGeometry() {
  const { width: W, depth: D, span, bay, eave, ridge } = greenhouse;
  const spans = Math.round(W / span), bays = Math.round(D / bay);
  const rise = ridge - eave, half = span / 2, ang = Math.atan2(rise, half);
  const len = 2.2, open = 0.28;
  const parts: THREE.BufferGeometry[] = [];
  for (let s = 0; s < spans; s++)
    for (let b = 0; b < bays; b++) {
      if ((s + b) % 2) continue;
      const xm = -W / 2 + s * span + half;
      const z = -D / 2 + (b + 0.5) * (D / bays);
      const g = new THREE.PlaneGeometry(len, (D / bays) * 0.8).rotateX(-Math.PI / 2);
      g.translate(-len / 2, 0, 0); // hinge at x = 0
      g.rotateZ(Math.PI - ang + open);
      g.translate(xm, ridge + 0.04, z);
      parts.push(g.toNonIndexed());
    }
  return mergeGeometries(parts);
}

/** A trained tomato plant (1 m tall at scale 1, base at the origin): leaf cards up a stem. */
function tomatoGeometry() {
  const r = rng(42);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const y = 0.08 + (i / 12) * 0.88, a = i * 2.4 + r() * 0.6, size = 0.42 - (i / 12) * 0.1;
    const q = new THREE.PlaneGeometry(size * 1.6, size * 1.3);
    q.translate(0, size * 0.42, 0);
    q.rotateX(-0.6 - r() * 0.3);
    q.rotateY(a);
    q.translate(Math.sin(a) * 0.05, y, Math.cos(a) * 0.05);
    parts.push(q.toNonIndexed());
  }
  return mergeGeometries(parts);
}

function tomatoLeafTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(8);
  // dense, so the cut-out survives the low-resolution mip levels seen from afar
  for (let k = 0; k < 16; k++) {
    const ox = 20 + r() * 216, oy = 30 + r() * 200, dir = -Math.PI / 2 + (r() - 0.5) * 1.4, light = 32 + r() * 10;
    for (let j = 0; j < 4; j++)
      for (const side of [-1, 1]) {
        g.save();
        g.translate(ox + Math.cos(dir) * j * 22, oy + Math.sin(dir) * j * 22);
        g.rotate(dir + side * (1 + r() * 0.3));
        g.fillStyle = `hsl(${100 + r() * 12},52%,${light}%)`;
        g.beginPath();
        g.ellipse(17 - j * 2, 0, 17 - j * 2, 10 - j, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function crop() {
  const { width: W, depth: D } = greenhouse;
  const r = rng(19);
  const plants: THREE.Matrix4[] = [];
  const fruit: THREE.Matrix4[] = [];
  const gutters: THREE.Matrix4[] = [];
  const aisle = 2.4;
  for (let x = -W / 2 + 1.6; x <= W / 2 - 1.6; x += 1.6) {
    // rows run away from the camera on raised gutters, with a cross aisle by the front door
    const z0 = -D / 2 + 1.5, z1 = D / 2 - 1.5 - aisle;
    gutters.push(bar(V(x, 0.5, z0), V(x, 0.5, z1), 0.3, 0.12));
    for (let z = z0; z <= z1; z += 0.5) {
      const h = 2.4 + r() * 0.5; // high-wire tomatoes
      plants.push(new THREE.Matrix4().compose(V(x + (r() - 0.5) * 0.08, 0.56, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * 6.3), V(1, h, 1)));
      if (r() < 0.6) fruit.push(new THREE.Matrix4().compose(V(x + (r() - 0.5) * 0.4, 0.9 + r() * 0.8, z + (r() - 0.5) * 0.3), new THREE.Quaternion(), V(1, 1, 1).multiplyScalar(0.8 + r() * 0.5)));
    }
  }
  return { plants, fruit, gutters };
}

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, list: THREE.Matrix4[]) {
  useLayoutEffect(() => {
    const m = ref.current!;
    list.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [ref, list]);
}

/** Service/pump house and water tank beside the glass house, where the power line ends. */
function ServiceYard() {
  const block = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d8d2c6", roughness: 0.9 }), []);
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ color: "#6f777b", metalness: 0.6, roughness: 0.45 }), []);
  const tank = useMemo(() => new THREE.MeshStandardMaterial({ color: "#a9b0b4", metalness: 0.7, roughness: 0.4 }), []);
  const at = (x: number, z: number) => [x, heightAt(x, z), z] as [number, number, number];
  return (
    <group>
      <group position={at(46, -44)}>
        <mesh position-y={1.7} material={block} castShadow receiveShadow>
          <boxGeometry args={[10, 3.4, 7]} />
        </mesh>
        <mesh position-y={3.55} rotation-x={0.07} material={roof} castShadow>
          <boxGeometry args={[10.8, 0.15, 7.8]} />
        </mesh>
        <mesh position={[-2, 1.1, 3.51]}>
          <boxGeometry args={[1.2, 2.2, 0.05]} />
          <meshStandardMaterial color="#5c6468" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[2, 2, 3.51]}>
          <boxGeometry args={[1.6, 0.9, 0.04]} />
          <meshStandardMaterial color="#2b3236" roughness={0.1} metalness={0.4} />
        </mesh>
      </group>
      <group position={at(30, -44)}>
        <mesh position-y={2.2} material={tank} castShadow receiveShadow>
          <cylinderGeometry args={[3, 3, 4.4, 40]} />
        </mesh>
        <mesh position-y={4.5} material={tank}>
          <coneGeometry args={[3.05, 0.4, 40]} />
        </mesh>
      </group>
    </group>
  );
}

export function Greenhouse() {
  const { center, width: W, depth: D } = greenhouse;
  const base: [number, number, number] = [center[0], heightAt(center[0], center[1]), center[1]];
  const frameList = useMemo(frame, []);
  const glass = useMemo(glassGeometry, []);
  const vents = useMemo(ventGeometry, []);
  const plantGeo = useMemo(tomatoGeometry, []);
  const c = useMemo(crop, []);
  const frameRef = useRef<THREE.InstancedMesh>(null);
  const plantRef = useRef<THREE.InstancedMesh>(null);
  const fruitRef = useRef<THREE.InstancedMesh>(null);
  const gutterRef = useRef<THREE.InstancedMesh>(null);
  useInstances(frameRef, frameList);
  useInstances(plantRef, c.plants);
  useInstances(fruitRef, c.fruit);
  useInstances(gutterRef, c.gutters);

  const mats = useMemo(() => {
    return {
      alu: new THREE.MeshStandardMaterial({ color: "#c7cdd2", metalness: 0.8, roughness: 0.35 }),
      // clean horticultural glass: mostly see-through, with sky and sun reflections on top
      glass: new THREE.MeshPhysicalMaterial({
        color: "#e6f1ee",
        transparent: true,
        opacity: 0.11,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 0.25,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.75,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      floor: new THREE.MeshStandardMaterial({ color: "#cfd2c9", roughness: 0.85 }),
      apron: new THREE.MeshStandardMaterial({ color: "#b9b5ac", roughness: 0.92 }),
      leaves: new THREE.MeshStandardMaterial({ map: tomatoLeafTexture(), alphaTest: 0.28, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7 }),
      fruit: new THREE.MeshStandardMaterial({ color: "#c7321d", roughness: 0.3 }),
      gutter: new THREE.MeshStandardMaterial({ color: "#f2f2ee", roughness: 0.5 }),
    };
  }, []);

  return (
    <group>
      <group position={base}>
        {/* white ground cover inside, concrete apron at the front door */}
        <mesh rotation-x={-Math.PI / 2} position-y={0.04} material={mats.floor} receiveShadow>
          <planeGeometry args={[W - 0.3, D - 0.3]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, D / 2 + 5]} material={mats.apron} receiveShadow>
          <planeGeometry args={[W + 6, 10]} />
        </mesh>
        <instancedMesh ref={frameRef} args={[undefined, mats.alu, frameList.length]} castShadow>
          <boxGeometry />
        </instancedMesh>
        <instancedMesh ref={gutterRef} args={[undefined, mats.gutter, c.gutters.length]} receiveShadow>
          <boxGeometry />
        </instancedMesh>
        <instancedMesh ref={plantRef} args={[plantGeo, mats.leaves, c.plants.length]} castShadow receiveShadow />
        <instancedMesh ref={fruitRef} args={[undefined, mats.fruit, c.fruit.length]}>
          <icosahedronGeometry args={[0.06, 0]} />
        </instancedMesh>
        <mesh geometry={glass} material={mats.glass} renderOrder={2} />
        <mesh geometry={vents} material={mats.glass} renderOrder={3} />
        {/* exhaust fans on the far gable */}
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[-W / 2 + 6 + i * 10.3, 2.2, -D / 2 - 0.35]} castShadow>
            <boxGeometry args={[1.5, 1.5, 0.6]} />
            <meshStandardMaterial color="#9da5aa" metalness={0.6} roughness={0.45} />
          </mesh>
        ))}
        {/* sliding doors in the front gable */}
        <mesh position={[0, 1.4, D / 2 + 0.03]}>
          <boxGeometry args={[3.6, 2.8, 0.04]} />
          <meshStandardMaterial color="#b9c3c6" metalness={0.6} roughness={0.3} transparent opacity={0.6} />
        </mesh>
      </group>
      <ServiceYard />
    </group>
  );
}
