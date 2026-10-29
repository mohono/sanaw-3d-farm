import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { orchard } from "./layout";
import { tex } from "./textures";
import { rng } from "./Wheat";
import { light } from "./config";
import { sunDirection } from "./SkyDome";
import { bakeImpostor, texturesReady, type Impostor } from "./impostor";
import { ImpostorCards, type CardSpot } from "./ImpostorCards";

// The apple orchard: rows of mid-size apple trees (x = multiples of 5 m, 3.2 m apart in the row).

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
  for (let k = 0; k < 3; k++) {
    const a = k * ((Math.PI * 2) / 3) + 0.4;
    limb(crotch, new THREE.Vector3(Math.cos(a) * 1.1, 2.0, Math.sin(a) * 1.1), 0.06, 0.02);
  }
  return mergeGeometries(parts);
}

/** About 60 leaf cards filling a rounded crown centred at 2.4 m. */
function canopyGeometry() {
  const r = rng(29);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 60; i++) {
    // points inside a slightly flattened sphere, denser toward the outside
    const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rad = 0.55 + 0.45 * Math.cbrt(r());
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 1.45 * rad, 2.35 + Math.cos(v) * 1.05 * rad, Math.sin(v) * Math.sin(u) * 1.45 * rad);
    const q = new THREE.PlaneGeometry(1.15, 1.0);
    q.rotateX(r() * Math.PI);
    q.rotateY(r() * Math.PI * 2);
    q.translate(p.x, p.y, p.z);
    parts.push(q.toNonIndexed());
  }
  return mergeGeometries(parts);
}

/** A few apples hung on the outside of the crown (a pixel or two from the hero camera). */
function applesGeometry() {
  const r = rng(31);
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 18; i++) {
    const u = r() * Math.PI * 2, v = 0.6 + r() * 1.7;
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 1.35, 2.3 + Math.cos(v) * 0.95, Math.sin(v) * Math.sin(u) * 1.35);
    const g = new THREE.IcosahedronGeometry(0.075, 0).toNonIndexed();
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

/** Tree positions: rows at x = multiples of 5 m, 3.2 m apart in the row, the odd tree missing. */
function plant(): CardSpot[] {
  const r = rng(57);
  const xs = orchard.map((p) => p[0]), zs = orchard.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const out: CardSpot[] = [];
  for (let x = Math.ceil((x0 + 3) / ROW_GAP) * ROW_GAP; x <= x1 - 3; x += ROW_GAP)
    for (let z = z1 - 4; z >= z0 + 4; z -= IN_ROW) {
      if (r() < 0.03) continue; // a gap where a tree was lost
      out.push({ x: x + (r() - 0.5) * 0.25, z: z + (r() - 0.5) * 0.4, h: TREE_H * (0.85 + r() * 0.3) });
    }
  return out;
}

/** Height of the modelled apple tree (trunk base to crown top). */
const TREE_H = 3.45;

/**
 * The orchard. One apple tree is modelled in full (trunk, scaffold branches, leaf-card crown,
 * apples), lit by the scene's sun and sky, and baked into an impostor; ~1,700 cards then
 * stand in the rows, one quad each.
 */
export function Orchard() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const spots = useMemo(plant, []);
  const [imp, setImp] = useState<Impostor | null>(null);

  useEffect(() => {
    let alive = true;
    if (!baked) {
      const bark = tex("bark_brown_02", "diff").clone();
      bark.repeat.set(1, 3);
      bark.needsUpdate = true;
      const mats = [
        new THREE.MeshStandardMaterial({ map: bark, color: "#8f8274", roughness: 1 }),
        new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
      ];
      const tree = [new THREE.Mesh(woodGeometry(), mats[0]), new THREE.Mesh(canopyGeometry(), mats[1]), new THREE.Mesh(applesGeometry(), mats[2])];
      baked = texturesReady(mats).then(() =>
        bakeImpostor(gl, tree, { sun: sunDirection(), sunColor: light.sunColor, sunIntensity: light.sunIntensity, environment: scene.environment, tile: 192 }),
      );
    }
    baked.then((b) => alive && setImp(b));
    return () => {
      alive = false;
    };
  }, [gl, scene]);

  if (!imp) return null;
  return <ImpostorCards imp={imp} objectHeight={TREE_H} spots={spots} seed={57} sway={0.018} nearRadius={32} />;
}

let baked: Promise<Impostor> | null = null;

