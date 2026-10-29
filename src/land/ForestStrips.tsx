import { useMemo } from "react";
import * as THREE from "three";
import { heightAt, riverDist } from "./terrain";
import { distToLine, road } from "./layout";
import { railway, river, road2 } from "./world";
import { rng } from "./Wheat";
import type { Pt } from "./layout";

// Distant tree lines and hedgerows: a lumpy ridge of crowns along a path. From several
// hundred metres away, in the haze, it reads as a row of trees at a fraction of the cost.

/** Paths of the far shelter belts and hedgerows (beyond the modelled trees). */
const strips: { pts: Pt[]; height: number; width: number }[] = [
  { pts: [[-1900, -600], [-1300, -625], [-900, -640], [-400, -600], [0, -590], [500, -640], [900, -660], [1900, -620]], height: 14, width: 12 },
  { pts: [[-2000, -1020], [-1400, -1000], [-800, -980], [-200, -1040], [300, -1060], [1100, -1010], [2000, -1000]], height: 16, width: 16 },
  { pts: [[-2000, -1500], [-700, -1470], [0, -1450], [900, -1500], [2000, -1520]], height: 18, width: 20 },
  { pts: [[-900, -340], [-930, -1000]], height: 13, width: 9 },
  { pts: [[760, -360], [720, -1010]], height: 14, width: 10 },
  { pts: [[-1230, -180], [-1250, 340]], height: 12, width: 8 },
  { pts: [[-640, 260], [-1500, 290]], height: 11, width: 8 },
  { pts: [[620, -300], [1500, -330]], height: 15, width: 11 },
];

function stripGeometry(pts: Pt[], height: number, width: number, seed: number) {
  const r = rng(seed);
  const samples: { x: number; z: number; nx: number; nz: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let d = 0; d < len; d += 2.5) samples.push({ x: ax + ((bx - ax) * d) / len, z: az + ((bz - az) * d) / len, nx, nz });
  }
  // crown heights: a bump every 5–9 m, plus gaps now and then
  const crowns: number[] = [];
  let next = 0, cur = 0;
  for (let i = 0; i < samples.length; i++) {
    if (i >= next) {
      const swell = 0.75 + 0.35 * Math.sin(i * 0.031 + seed) * Math.sin(i * 0.0071 + seed * 2);
      cur = r() < 0.07 ? 0.15 : (0.6 + r() * 0.5) * swell;
      next = i + 1 + Math.floor(r() * 2);
    }
    crowns.push(cur);
  }
  const across = 7;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  // gaps where the river, the railway and the roads pass through the belt
  const open = samples.map((s) => riverDist(s.x, s.z) < river.waterHalf + 12 || distToLine(s.x, s.z, railway) < 14 || distToLine(s.x, s.z, road) < 12 || distToLine(s.x, s.z, road2) < 12);
  samples.forEach((s, i) => {
    // smooth the crown profile a little between bumps
    const k = (crowns[Math.max(0, i - 1)] + crowns[i] * 2 + crowns[Math.min(crowns.length - 1, i + 1)]) / 4;
    const h = height * k;
    for (let j = 0; j < across; j++) {
      const t = (j / (across - 1)) * 2 - 1;
      const y = open[i] || j === 0 || j === across - 1 ? -1.5 : h * (1 - Math.pow(Math.abs(t), 5) * 0.75) + (r() - 0.5) * 2.2;
      const x = s.x + s.nx * t * width * 0.5, z = s.z + s.nz * t * width * 0.5;
      pos.push(x, heightAt(x, z) + y, z);
      const l = 0.75 + r() * 0.3;
      c.setRGB(0.1 * l, 0.125 * l, 0.07 * l);
      col.push(c.r, c.g, c.b);
    }
    if (i < samples.length - 1)
      for (let j = 0; j < across - 1; j++) {
        const a = i * across + j, b = a + across;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function ForestStrips() {
  const geometry = useMemo(() => {
    const gs = strips.map((s, i) => stripGeometry(s.pts, s.height, s.width, 100 + i));
    const merged = new THREE.BufferGeometry();
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    let off = 0;
    for (const g of gs) {
      pos.push(...(g.getAttribute("position").array as Float32Array));
      col.push(...(g.getAttribute("color").array as Float32Array));
      idx.push(...Array.from(g.getIndex()!.array, (i) => i + off));
      off += g.getAttribute("position").count;
    }
    merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    merged.setIndex(idx);
    merged.computeVertexNormals();
    return merged;
  }, []);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide} />
    </mesh>
  );
}
