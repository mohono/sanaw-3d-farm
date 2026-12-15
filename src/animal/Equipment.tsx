import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Model, sides, type XYZ } from "./Workshop";
import { rng } from "../land/Wheat";

// Small parts modelled in metres. The same cable and fitting geometry is used
// on the poultry controller and the outdoor hive logger.
export const inox = "#b5b4aa",
  graphite = "#313637",
  porcelain = "#deded4",
  rubber = "#1f2221";
export class Equipment extends Model {
  case(c: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.003) {
    this.add(c, new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z));
  }
  lead(points: XYZ[], radius = 0.0035) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    this.add(rubber, new THREE.TubeGeometry(curve, points.length * 5, radius, 7, false));
  }
  bolt(x: number, y: number, z: number, r = 0.004) {
    this.disc(graphite, x, y, z, r * 1.35, r * 0.44);
    this.pipe(inox, [x, y, z], [x, y, z + r * 0.86], r, r, 6);
    this.disc("#646666", x, y, z + r * 0.88, r * 0.48, r * 0.12);
  }
  panel(x: number, y: number, z: number, w: number, h: number, d: number) {
    this.case("#aaa99e", x, y, z - d * 0.55, w, h, d * 0.9, 0.008);
    this.case(graphite, x, y, z - d * 0.11, w - 0.002, h - 0.002, 0.009);
    this.case(porcelain, x, y, z - d * 0.045, w, h, d * 0.1);
    for (const i of sides) for (const j of sides) this.bolt(x + i * (w / 2 - 0.011), y + j * (h / 2 - 0.011), z + 0.001);
  }
  gland(x: number, y: number, z: number) {
    this.pipe(graphite, [x, y, z], [x, y - 0.012, z], 0.011, 0.011, 6);
    this.pipe(rubber, [x, y - 0.012, z], [x, y - 0.024, z], 0.008, 0.006, 12);
  }
  guard(x: number, y: number, z: number, r: number) {
    for (let i = 1; i <= 12; i++) this.add(inox, new THREE.TorusGeometry((r * i) / 12, 0.003, 5, 48).translate(x, y, z));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      this.pipe(graphite, [x, y, z - 0.005], [x + r * Math.cos(a), y + r * Math.sin(a), z - 0.005], 0.005);
    }
    this.disc("#747978", x, y, z, r * 0.13, 0.018);
  }
}

function grain() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d")!,
    rand = rng(981);
  g.fillStyle = "#ece7dc";
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 1850; i++) {
    const y = rand() * 560 - 24,
      x = rand() * 1390 - 430;
    g.lineWidth = i % 7 === 0 ? rand() * 6 : rand() * 1.25;
    g.strokeStyle = i % 4 ? "rgba(73,49,22," + rand() * 0.23 + ")" : "#ffffff55";
    g.beginPath();
    for (let j = 0; j < 410; j += 6) {
      const a = x + j;
      const knot = Math.exp(-(((a - 675) / 95) ** 2 + ((y - 235) / 45) ** 2));
      g.lineTo(a, y + 4 * Math.sin(a * 0.012 + y * 0.02) + (y - 235) * knot * 1.65 + rand() * 0.8);
    }
    g.stroke();
  }
  for (let i = 0; i < 20000; i++) {
    g.fillStyle = i % 3 ? "#452c191f" : "#ffffff50";
    g.fillRect(rand() * 1024, rand() * 512, rand() * 6, rand() * 1.5);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

export function Timber({ make }: { make: () => Model }) {
  const map = useMemo(grain, []);
  useEffect(() => () => map.dispose(), [map]);
  const geometry = useMemo(() => {
    const geo = make().build(),
      p = geo.getAttribute("position"),
      n = geo.getAttribute("normal");
    const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      uv.setXY(i, (Math.abs(n.getX(i)) > 0.7 ? z : x) * 1.23 + y * 0.13, (Math.abs(n.getY(i)) > 0.7 ? z : y) * 2.46);
    }
    geo.setAttribute("uv", uv);
    return geo;
  }, [make]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors map={map} bumpMap={map} bumpScale={0.001} roughness={0.87} />
    </mesh>
  );
}

export function Plate({ at, text, width }: { at: XYZ; text: string; width: number }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#e1e1d7";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#535a58";
    g.lineWidth = 4;
    g.strokeRect(5, 5, 502, 118);
    g.fillStyle = "#242927";
    g.font = "bold 80px monospace";
    g.textAlign = "center";
    g.fillText(text, 256, 92, 415);
    for (const x of [22, 490]) {
      g.beginPath();
      g.arc(x, 64, 7, 0, Math.PI * 2);
      g.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={at} receiveShadow>
      <planeGeometry args={[width, width * 0.25]} />
      <meshStandardMaterial map={map} roughness={0.63} />
    </mesh>
  );
}
