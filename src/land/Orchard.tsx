import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { orchard } from "./layout";
import { heightAt } from "./terrain";
import { tex } from "./textures";
import { rng } from "./Wheat";
import { wind, windGLSL } from "./wind";

// The apple orchard: rows of mid-size trees (x = multiples of 5 m, 3.2 m apart in the row),
// each a trunk with scaffold branches, a canopy of leaf cards and red apples. Every part is
// one instanced mesh, so ~1,700 trees cost a handful of draw calls.

const ROW_GAP = 5;
const IN_ROW = 3.2;

/** A cluster of glossy apple leaves on a canvas (transparent background). */
function leafTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const r = rng(13);
  // densely packed, so the cut-out survives the low-resolution mip levels seen from afar
  for (let i = 0; i < 190; i++) {
    const x = S * (0.06 + r() * 0.88), y = S * (0.06 + r() * 0.88);
    const a = r() * Math.PI * 2;
    const len = 26 + r() * 16, w = len * 0.42;
    const l = 0.55 + r() * 0.5;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const grd = g.createLinearGradient(0, -w, 0, w);
    grd.addColorStop(0, `rgb(${Math.round(70 * l)},${Math.round(112 * l)},${Math.round(44 * l)})`);
    grd.addColorStop(1, `rgb(${Math.round(42 * l)},${Math.round(80 * l)},${Math.round(30 * l)})`);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.3, -w, len * 0.85, -w * 0.6, len, 0);
    g.bezierCurveTo(len * 0.85, w * 0.6, len * 0.3, w, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(${Math.round(150 * l)},${Math.round(175 * l)},${Math.round(110 * l)},0.5)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(len * 0.9, 0);
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Trunk, a short central leader and four scaffold branches; 1 m = 1 unit, base at the origin. */
function woodGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) => {
    const dir = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r1, r0, dir.length(), 6, 1, true);
    g.translate(0, dir.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    g.translate(from.x, from.y, from.z);
    parts.push(g);
  };
  const base = new THREE.Vector3(0, 0, 0), crotch = new THREE.Vector3(0, 0.95, 0);
  limb(base, crotch, 0.11, 0.09);
  limb(crotch, new THREE.Vector3(0.05, 2.6, 0), 0.08, 0.03);
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + 0.4;
    limb(crotch, new THREE.Vector3(Math.cos(a) * 1.1, 2.0, Math.sin(a) * 1.1), 0.06, 0.02);
  }
  return mergeGeometries(parts);
}

/** About 70 leaf cards filling a rounded crown centred at 2.4 m. */
function canopyGeometry() {
  const r = rng(29);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 72; i++) {
    // points inside a slightly flattened sphere, denser toward the outside
    const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rad = 0.55 + 0.45 * Math.cbrt(r());
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 1.45 * rad, 2.35 + Math.cos(v) * 1.05 * rad, Math.sin(v) * Math.sin(u) * 1.45 * rad);
    const q = new THREE.PlaneGeometry(1.05, 0.95);
    q.rotateX(r() * Math.PI);
    q.rotateY(r() * Math.PI * 2);
    q.translate(p.x, p.y, p.z);
    parts.push(q.toNonIndexed());
  }
  return mergeGeometries(parts);
}

/** About 22 apples hung on the outside of the crown, each with its own red-to-green colour. */
function applesGeometry() {
  const r = rng(31);
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 22; i++) {
    const u = r() * Math.PI * 2, v = 0.6 + r() * 1.7;
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 1.35, 2.3 + Math.cos(v) * 0.95, Math.sin(v) * Math.sin(u) * 1.35);
    const g = new THREE.IcosahedronGeometry(0.06, 0).toNonIndexed();
    g.translate(p.x, p.y, p.z);
    const t = r();
    c.setRGB(0.62 + t * 0.2, 0.06 + (1 - t) * 0.28, 0.04);
    const col = new Float32Array(g.getAttribute("position").count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([c.r, c.g, c.b], k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  }
  return mergeGeometries(parts);
}

type Tree = { m: THREE.Matrix4; tint: THREE.Color };

function plant(): Tree[] {
  const r = rng(57);
  const xs = orchard.map((p) => p[0]), zs = orchard.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const out: Tree[] = [];
  for (let x = Math.ceil((x0 + 3) / ROW_GAP) * ROW_GAP; x <= x1 - 3; x += ROW_GAP)
    for (let z = z1 - 4; z >= z0 + 4; z -= IN_ROW) {
      if (r() < 0.03) continue; // a gap where a tree was lost
      const s = 0.85 + r() * 0.3;
      const tx = x + (r() - 0.5) * 0.25, tz = z + (r() - 0.5) * 0.4;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(tx, heightAt(tx, tz), tz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * Math.PI * 2, (r() - 0.5) * 0.06)),
        new THREE.Vector3(s * (0.9 + r() * 0.2), s, s * (0.9 + r() * 0.2)),
      );
      const l = 0.85 + r() * 0.3;
      out.push({ m, tint: new THREE.Color(l * (0.95 + r() * 0.1), l, l * (0.9 + r() * 0.1)) });
    }
  return out;
}

export function Orchard() {
  const trees = useMemo(plant, []);
  const geo = useMemo(() => ({ wood: woodGeometry(), canopy: canopyGeometry(), apples: applesGeometry() }), []);
  const wood = useRef<THREE.InstancedMesh>(null);
  const canopy = useRef<THREE.InstancedMesh>(null);
  const apples = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(() => {
    const bark = tex("bark_brown_02", "diff").clone();
    bark.repeat.set(1, 3);
    bark.needsUpdate = true;
    const map = leafTexture();
    const leaves = new THREE.MeshStandardMaterial({ map, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
    leaves.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind.uniforms.uTime;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uTime;\n${windGLSL}`)
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, normalize(position - vec3(0.0, 2.35, 0.0)), 0.7));")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          float sway = gustAt(ip.xz, uTime) * max(0.0, position.y - 1.4) * 0.05;
          transformed.x += sway;
          transformed.z += sway * 0.6;`,
        );
    };
    // dappled shadows: the shadow pass respects the leaf cut-outs
    const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.3, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    return {
      wood: new THREE.MeshStandardMaterial({ map: bark, color: "#8f8274", roughness: 0.95 }),
      leaves,
      depth,
      apples: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
    };
  }, []);

  useLayoutEffect(() => {
    for (const ref of [wood, canopy, apples]) {
      const mesh = ref.current!;
      trees.forEach((t, i) => mesh.setMatrixAt(i, t.m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    const c = canopy.current!;
    trees.forEach((t, i) => c.setColorAt(i, t.tint));
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
  }, [trees]);

  return (
    <group>
      <instancedMesh ref={wood} args={[geo.wood, mats.wood, trees.length]} castShadow receiveShadow />
      <instancedMesh ref={canopy} args={[geo.canopy, mats.leaves, trees.length]} castShadow receiveShadow customDepthMaterial={mats.depth} />
      <instancedMesh ref={apples} args={[geo.apples, mats.apples, trees.length]} />
    </group>
  );
}
