import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bar, plain, tube, V } from "../kit/geo";
import { siteMaterials } from "../kit/site";
import { gh } from "./climate";
import { Bars, Near } from "../kit/scene";
import { house, spanX } from "./layout";

// The energy and shade screens under the gutters: aluminised strip cloth on support wires,
// pulled gutter to gutter across each span by a wire drive. Drawn over the crop in the
// compartment on fan-and-pad cooling (it cuts the sun's load on the pads), and pulled back into
// its bundle when the vents are open so the hot air can reach them. Moved in the vertex shader;
// the same number drives a whole compartment.

const { spans, span, z0, z1, y: Y } = house;
const H = Y + 5.75;
const SEGS = 12;

function cloth() {
  const parts: THREE.BufferGeometry[] = [];
  for (let s = 0; s < spans; s++) {
    const xl = spanX(s) + 0.1;
    const comp = s < 8 ? 0 : 1;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], k: number[] = [], grp: number[] = [], base: number[] = [];
    for (let i = 0; i < SEGS; i++) {
      const a = i / SEGS, b = (i + 1) / SEGS;
      for (const [u, z] of [[a, z0], [a, z1], [b, z1], [a, z0], [b, z1], [b, z0]] as const) {
        pos.push(0, H, z);
        uv.push(u * 10, z / 2);
        nor.push(0, 1, 0);
        k.push(u);
        grp.push(comp);
        base.push(xl);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("aU", new THREE.Float32BufferAttribute(k, 1));
    g.setAttribute("aGroup", new THREE.Float32BufferAttribute(grp, 1));
    g.setAttribute("aBase", new THREE.Float32BufferAttribute(base, 1));
    parts.push(g);
  }
  const m = mergeGeometries(parts);
  m.boundingSphere = new THREE.Sphere(V((house.x0 + house.x1) / 2, H, (z0 + z1) / 2), 120);
  return m;
}

function clothMaterial() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 8;
  const g = c.getContext("2d")!;
  for (let x = 0; x < 64; x += 8) {
    g.fillStyle = x % 16 ? "#dfe2df" : "#a9adab";
    g.fillRect(x, 0, 8, 8);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, color: "#b9bcb7", metalness: 0.25, roughness: 0.62, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDeploy = { value: gh.screen };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aU, aGroup, aBase;\nuniform float uDeploy[2];").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float d = uDeploy[int(aGroup + 0.5)];
        transformed.x = aBase + aU * (0.16 + ${(span - 0.36).toFixed(2)} * d);
        transformed.y += sin(aU * 40.0) * 0.05 * (1.0 - d) - sin(aU * 3.1416) * 0.05;
      }`,
    );
  };
  m.customProgramCacheKey = () => "gh-screen";
  return m;
}

export function Screens() {
  const geo = useMemo(cloth, []);
  const mat = useMemo(clothMaterial, []);
  const sm = siteMaterials();
  const { wires, motor } = useMemo(() => {
    const wires: THREE.Matrix4[] = [];
    const motor: THREE.BufferGeometry[] = [];
    for (let s = 0; s < spans; s++) {
      const xl = spanX(s);
      for (let k = 1; k < 7; k++) wires.push(bar(V(xl, H + 0.03, z0 + (k / 7) * (z1 - z0)), V(xl + span, H + 0.03, z0 + (k / 7) * (z1 - z0)), 0.006));
      wires.push(bar(V(xl + 0.12, H + 0.14, z0), V(xl + 0.12, H + 0.14, z1), 0.035));
      motor.push(plain(tube(V(xl + 0.12, H + 0.14, z1 - 3), V(xl + 0.12, H + 0.14, z1 - 2.5), 0.08, 10)));
    }
    return { wires, motor: mergeGeometries(motor) };
  }, []);
  const rect = { x0: house.x0, x1: house.x1, z0, z1 };
  return (
    <group name="gh-screens">
      <mesh geometry={geo} material={mat} renderOrder={1} />
      <Near rect={rect} r={70}>
        <Bars list={wires} material={sm.galv} />
        <mesh geometry={motor} material={sm.blue} />
      </Near>
    </group>
  );
}
