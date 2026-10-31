import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { roadPath } from "./layout";
import { lakeWater } from "./terrain";
import { rng } from "./Wheat";
import { lake, river, riverWater } from "./world";

// Open water: the river winding through its valley to the east and the lake to the south-east.
// Both are flat sheets laid just above their beds, wide enough that their edges tuck under the
// banks; the sky and sun reflect off them, and slow ripples drift downstream.

/** A tiling ripple normal map: overlapping soft wavelets, as seen from well above. */
export function rippleNormals() {
  const S = 256;
  const h = new Float32Array(S * S);
  const r = rng(77);
  for (let k = 0; k < 90; k++) {
    const cx = r() * S, cy = r() * S, rad = 6 + r() * 26, amp = (r() - 0.5) * 2;
    for (let y = -rad; y <= rad; y++)
      for (let x = -rad; x <= rad; x++) {
        const d = Math.hypot(x, y) / rad;
        if (d >= 1) continue;
        const px = (Math.floor(cx + x) + S) % S, py = (Math.floor(cy + y) + S) % S;
        h[py * S + px] += amp * Math.cos(d * Math.PI * 1.5) * (1 - d);
      }
  }
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const n = new THREE.Vector3(-dx, -dy, 2).normalize();
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function riverGeometry() {
  const { pts, step } = roadPath(river.pts);
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const W = river.waterHalf;
  pts.forEach((p, i) => {
    for (const side of [-1, 1]) {
      const x = p.x - p.tz * side * W, z = p.z + p.tx * side * W;
      pos.push(x, riverWater(p.z), z);
      uv.push((side * W) / 30, (i * step) / 30);
    }
    if (i > 0) {
      const a = (i - 1) * 2, b = i * 2;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function lakeGeometry() {
  const g = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
  g.scale(lake.rx * 1.45, 1, lake.rz * 1.45).rotateY(lake.rot).translate(lake.x, lakeWater(), lake.z);
  // world-scaled ripples, matching the river's
  const p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 30, p.getZ(i) / 30);
  return g;
}

export function Water() {
  const river = useMemo(riverGeometry, []);
  const lakeGeo = useMemo(lakeGeometry, []);
  const normals = useMemo(rippleNormals, []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3b5058",
        roughness: 0.06,
        metalness: 0.55,
        envMapIntensity: 1.1,
        normalMap: normals,
        normalScale: new THREE.Vector2(0.18, 0.18),
      }),
    [normals],
  );
  // ripples drift slowly (downstream on the river, with the wind on the lake)
  useFrame((s) => normals.offset.set(s.clock.elapsedTime * 0.004, s.clock.elapsedTime * 0.012));
  return (
    <group>
      <mesh geometry={river} material={material} receiveShadow />
      <mesh geometry={lakeGeo} material={material} receiveShadow />
    </group>
  );
}
