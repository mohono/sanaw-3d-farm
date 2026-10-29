import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { road, roadPath, roadWidth, shoulderWidth, type Pt } from "./layout";
import { groundAt, riverDist, roadSurfaceAt } from "./terrain";
import { river, riverFloor } from "./world";
import { rng } from "./Wheat";

// The country road behind the farm: a ribbon of worn asphalt laid on the terrain mesh, with
// solid edge lines, a dashed centre line, the darker polish of tyres in each lane and gravel
// shoulders (drawn here rather than in the field map, whose blended edges would misread).

/** Metres of road per repeat of the asphalt texture. */
const REPEAT = 28;
/** Points across the ribbon, so it follows the ground's triangles instead of cutting through them. */
const ACROSS = 7;
/** Asphalt plus both shoulders. */
const FULL = roadWidth + shoulderWidth * 2;

function asphaltTexture() {
  const W = 192, H = 512; // the full width across, 28 m along
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(91);
  const m = W / FULL; // pixels per metre across
  // gravel shoulders, fading into the verge grass at the outer edge
  g.fillStyle = "#8a8170";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7000; i++) {
    const l = 100 + r() * 70;
    g.fillStyle = `rgba(${l},${l - 8},${l - 22},${0.3 + r() * 0.4})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  for (const [x0, x1] of [[0, 0.5], [FULL, FULL - 0.5]]) {
    const grad = g.createLinearGradient(x0 * m, 0, x1 * m, 0);
    grad.addColorStop(0, "rgba(96,104,58,0.95)");
    grad.addColorStop(1, "rgba(96,104,58,0)");
    g.fillStyle = grad;
    g.fillRect(Math.min(x0, x1) * m, 0, 0.5 * m, H);
  }
  // the asphalt, with aggregate speckle
  g.save();
  g.translate(shoulderWidth * m, 0);
  g.fillStyle = "#64635f";
  g.fillRect(0, 0, roadWidth * m, H);
  for (let i = 0; i < 9000; i++) {
    const l = 70 + r() * 60;
    g.fillStyle = `rgba(${l},${l - 2},${l - 6},${0.25 + r() * 0.3})`;
    g.fillRect(r() * roadWidth * m, r() * H, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // tyre polish: two darker bands in each lane
  for (const lane of [-1.75, 1.75])
    for (const side of [-0.85, 0.85]) {
      const x = (roadWidth / 2 + lane + side) * m;
      const grad = g.createLinearGradient(x - 0.45 * m, 0, x + 0.45 * m, 0);
      grad.addColorStop(0, "rgba(40,40,40,0)");
      grad.addColorStop(0.5, "rgba(40,40,40,0.22)");
      grad.addColorStop(1, "rgba(40,40,40,0)");
      g.fillStyle = grad;
      g.fillRect(x - 0.45 * m, 0, 0.9 * m, H);
    }
  // one faint patch repair and a few cracks
  g.fillStyle = "rgba(52,52,50,0.18)";
  g.fillRect(r() * roadWidth * m * 0.6, r() * H, (0.8 + r() * 1.2) * m, (1 + r() * 2) * m);
  g.strokeStyle = "rgba(35,35,33,0.5)";
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    let x = r() * roadWidth * m, y = r() * H;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 14), (y += r() * 12));
    g.stroke();
  }
  // markings: solid edge lines 0.3 m in, dashed centre line (4.5 m dash, 9.5 m gap)
  g.fillStyle = "rgba(226,224,214,0.85)";
  for (const x of [0.3, roadWidth - 0.45]) g.fillRect(x * m, 0, 0.15 * m, H);
  const mz = H / REPEAT;
  for (const z0 of [2, 16]) g.fillRect((roadWidth / 2 - 0.06) * m, z0 * mz, 0.12 * m, 4.5 * mz);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** The road ribbon, with sloped skirts down to the ground wherever it runs raised on an embankment. */
function roadGeometry(line: Pt[]) {
  const { pts, step } = roadPath(line);
  const cols = ACROSS + 2;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  pts.forEach((p, i) => {
    const onBridge = riverDist(p.x, p.z) < river.waterHalf + 4;
    const at = (o: number) => [p.x - p.tz * o, p.z + p.tx * o] as const;
    const row: [number, number, number, number][] = [];
    for (let k = 0; k < ACROSS; k++) {
      const a = k / (ACROSS - 1);
      const [x, z] = at((a - 0.5) * FULL); // + is to the right of travel
      row.push([x, roadSurfaceAt(x, z) + 0.05, z, a]);
    }
    // skirts: the embankment's side slope, 1 in 1.6, down to the ground
    for (const side of [-1, 1]) {
      const edge = row[side < 0 ? 0 : ACROSS - 1];
      const [ex, ez] = [edge[0], edge[2]];
      const drop = edge[1] - groundAt(ex, ez);
      let skirt: [number, number, number, number] = [ex, edge[1] - 0.04, ez, edge[3]];
      if (!onBridge && drop > 0.25) {
        const [x, z] = at(side * (FULL / 2 + drop * 1.6));
        skirt = [x, groundAt(x, z) - 0.1, z, edge[3]];
      }
      if (side < 0) row.unshift(skirt);
      else row.push(skirt);
    }
    for (const [x, y, z, a] of row) {
      pos.push(x, y, z);
      uv.push(a, (i * step) / REPEAT);
    }
    if (i > 0)
      for (let k = 0; k < cols - 1; k++) {
        const a = (i - 1) * cols + k, b = i * cols + k;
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

/** Concrete bridges where a road crosses the river: deck slab, parapets and two piers. */
function bridgeGeometry(line: Pt[]) {
  const { pts, step } = roadPath(line);
  const parts: THREE.BufferGeometry[] = [];
  let i0 = -1;
  pts.forEach((p, i) => {
    const over = riverDist(p.x, p.z) < river.waterHalf + 4;
    if (over && i0 < 0) i0 = i;
    if (!over && i0 >= 0) {
      const a = pts[i0], b = pts[i - 1];
      const len = (i - 1 - i0) * step + 2;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const top = roadSurfaceAt(mx, mz);
      const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
      const place = (g: THREE.BufferGeometry, along: number, y: number, across = 0) =>
        g.rotateY(yaw).translate(mx + Math.cos(yaw) * along + Math.sin(yaw) * across, y, mz - Math.sin(yaw) * along + Math.cos(yaw) * across);
      parts.push(place(new THREE.BoxGeometry(len, 1.1, FULL + 1), 0, top - 0.55));
      for (const side of [-1, 1]) parts.push(place(new THREE.BoxGeometry(len, 1.0, 0.35), 0, top + 0.5, side * (FULL / 2 + 0.3)));
      const floor = riverFloor(mz);
      for (const t of [-1 / 6, 1 / 6]) parts.push(place(new THREE.BoxGeometry(1.8, top - floor, FULL - 1), t * len, (top + floor) / 2 - 0.5));
      i0 = -1;
    }
  });
  return parts.length ? mergeGeometries(parts.map((g) => g.toNonIndexed())) : null;
}

/** One road: its asphalt ribbon and any bridges. */
export function Road({ line = road }: { line?: Pt[] }) {
  const geometry = useMemo(() => roadGeometry(line), [line]);
  const bridges = useMemo(() => bridgeGeometry(line), [line]);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: asphaltTexture(),
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  );
  const concrete = useMemo(() => new THREE.MeshStandardMaterial({ color: "#aaa79f", roughness: 0.9 }), []);
  return (
    <group>
      <mesh geometry={geometry} material={material} receiveShadow />
      {bridges && <mesh geometry={bridges} material={concrete} castShadow receiveShadow />}
    </group>
  );
}
