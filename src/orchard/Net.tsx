import { useMemo } from "react";
import * as THREE from "three";
import { bar, V } from "../kit/geo";
import { Bars } from "../greenhouse/kit";
import { sunDirection } from "../land/SkyDome";
import { groundAt } from "../land/terrain";
import { net } from "./layout";

// The anti-hail net over the west block: pale crystal net laid in ridges over every second row and
// valleys between, so that hail rolls down and off rather than bellying it. Concrete-grey posts rise
// through the rows to carry the ridge wires, cross-cables tie them, and guyed posts lean out all
// round the edge. The sheet is drawn once, nearly clear when seen straight on and milky toward edge-on,
// lit up where it stands between the eye and the low sun. Its weave shows only close to.

const g = groundAt((net.x0 + net.x1) / 2, (net.z0 + net.z1) / 2);

/** The ridge-and-valley profile across x. */
function profile() {
  const pts: [number, number][] = [[net.x0, net.valley]];
  for (let x = net.firstRidge; x < net.x1; x += net.step) {
    pts.push([x, net.ridge]);
    if (x + net.step / 2 < net.x1) pts.push([x + net.step / 2, net.valley]);
  }
  pts.push([net.x1, net.valley + 0.2]);
  return pts;
}

const SEG = 12.5;

function sheet() {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  const pr = profile();
  const nz = Math.round((net.z1 - net.z0) / SEG);
  for (let i = 0; i < pr.length - 1; i++) {
    const [xa, ya] = pr[i], [xb, yb] = pr[i + 1];
    const n = new THREE.Vector3(-(yb - ya), xb - xa, 0).normalize();
    const w = Math.hypot(xb - xa, yb - ya);
    for (let k = 0; k < nz; k++) {
      const za = net.z0 + (k / nz) * (net.z1 - net.z0), zb = net.z0 + ((k + 1) / nz) * (net.z1 - net.z0);
      const q = [[xa, ya, za, 0, za], [xb, yb, za, w, za], [xb, yb, zb, w, zb], [xa, ya, za, 0, za], [xb, yb, zb, w, zb], [xa, ya, zb, 0, zb]];
      for (const [x, y, z, u, v] of q) {
        pos.push(x, g + y, z);
        uv.push(u, v);
        nor.push(n.x, n.y, n.z);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

function netMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#f3f4ee", roughness: 0.7, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  const sun = sunDirection();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNetSun = { value: sun };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vNetUv;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvNetUv = uv;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uNetSun;\nvarying vec2 vNetUv;")
      .replace(
        "#include <opaque_fragment>",
        `{
          vec3 fv = normalize(vViewPosition);
          float grazing = pow(1.0 - abs(dot(normalize(vNormal), fv)), 2.5);
          float glow = pow(max(dot(-fv, normalize((viewMatrix * vec4(uNetSun, 0.0)).xyz)), 0.0), 5.0);
          // the weave: threads every 3 cm, averaged out once they get smaller than a pixel
          vec2 cell = abs(fract(vNetUv / 0.03) - 0.5) * 2.0;
          float thread = max(smoothstep(0.72, 0.9, cell.x), smoothstep(0.72, 0.9, cell.y));
          float weaveFade = clamp(1.0 - max(fwidth(vNetUv.x), fwidth(vNetUv.y)) / 0.012, 0.0, 1.0);
          float a = mix(0.1, 0.42, grazing) + glow * 0.16;
          a *= mix(1.0, thread * 2.2, weaveFade);
          diffuseColor.a = clamp(a, 0.0, 0.85);
          outgoingLight += vec3(1.0, 0.78, 0.5) * glow * 0.22;
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "orchard-net";
  return m;
}

function members() {
  const list: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  const post = new THREE.Color("#a7a59b"), wire = new THREE.Color("#c4c8c9"), guy = new THREE.Color("#5a5d60");
  const pr = profile();
  const add = (a: THREE.Vector3, b: THREE.Vector3, w: number, c: THREE.Color) => {
    list.push(bar(a, b, w));
    colors.push(c);
  };
  for (let x = net.firstRidge; x < net.x1; x += net.step) {
    for (let z = net.z0 + 2; z <= net.z1 - 1; z += SEG) add(V(x, g - 0.1, z), V(x, g + net.ridge, z), 0.09, post);
    add(V(x, g + net.ridge + 0.01, net.z0), V(x, g + net.ridge + 0.01, net.z1), 0.012, wire);
  }
  // valley wires, cross-cables, edge posts and their guys
  for (const [x, y] of pr) if (y < net.ridge - 0.1) add(V(x, g + y, net.z0), V(x, g + y, net.z1), 0.008, wire);
  for (let z = net.z0 + 2; z <= net.z1 - 1; z += SEG * 2) for (let i = 0; i < pr.length - 1; i++) add(V(pr[i][0], g + pr[i][1], z), V(pr[i + 1][0], g + pr[i + 1][1], z), 0.008, wire);
  for (const [x, s] of [[net.x0, -1], [net.x1, 1]] as const) {
    for (let z = net.z0; z <= net.z1 + 0.1; z += SEG) {
      add(V(x + s * 0.7, g - 0.1, z), V(x, g + net.valley, z), 0.09, post);
      add(V(x, g + net.valley, z), V(x + s * 2.2, g, z), 0.014, guy);
    }
  }
  for (const [z, s] of [[net.z0, -1], [net.z1, 1]] as const) {
    for (let x = net.firstRidge; x < net.x1; x += net.step) {
      add(V(x, g + net.ridge, z), V(x, g, z + s * 2.2), 0.014, guy);
    }
  }
  return { list, colors };
}

export function Net() {
  const geo = useMemo(sheet, []);
  const mat = useMemo(netMaterial, []);
  const m = useMemo(members, []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.2 }), []);
  return (
    <group name="or-net">
      <Bars list={m.list} colors={m.colors} material={steel} />
      <mesh geometry={geo} material={mat} renderOrder={3} />
    </group>
  );
}
