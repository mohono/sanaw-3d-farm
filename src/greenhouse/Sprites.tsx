import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { rng } from "../land/Wheat";
import { WIND_DIR } from "../land/wind";
import { gh } from "./climate";

// Soft puffs for everything airborne here: fog inside the house, the fans' humid breath, the
// chimney's plume, the CO2 vaporiser, the spray where the well pours into its tank. Unlike the
// harvest's dust (a ring buffer written by the CPU, blown along by the outdoor wind) these stand
// in fixed places and loop for ever in the vertex shader, so a puff costs no CPU at all; each layer
// is switched by one number in gh.gate, and when it is off its puffs collapse and draw nothing.

export type Puff = {
  o: [number, number, number];
  v: [number, number, number];
  life: number;
  s0: number;
  s1: number;
  /** which gh.gate number it follows */
  gate: number;
  /** how much the outdoor wind carries it: 0 indoors */
  wind: number;
  alpha: number;
  /** 0 white mist, 1 warm pale smoke */
  tone: number;
};

const r = rng(1234);

function puffTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rr = rng(6);
  for (let k = 0; k < 7; k++) {
    const x = S / 2 + (rr() - 0.5) * S * 0.32, y = S / 2 + (rr() - 0.5) * S * 0.32, rad = S * (0.18 + rr() * 0.22);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, "rgba(255,255,255,0.5)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(c);
}

export function Sprites({ puffs }: { puffs: Puff[] }) {
  const { geometry, material } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const n = puffs.length;
    const o = new Float32Array(n * 3), v = new Float32Array(n * 3), l = new Float32Array(n * 4), m = new Float32Array(n * 4);
    puffs.forEach((p, i) => {
      o.set(p.o, i * 3);
      v.set(p.v, i * 3);
      l.set([p.life, r(), p.s0, p.s1], i * 4);
      m.set([p.gate, p.wind, p.alpha, p.tone], i * 4);
    });
    g.setAttribute("aO", new THREE.InstancedBufferAttribute(o, 3));
    g.setAttribute("aV", new THREE.InstancedBufferAttribute(v, 3));
    g.setAttribute("aL", new THREE.InstancedBufferAttribute(l, 4));
    g.setAttribute("aM", new THREE.InstancedBufferAttribute(m, 4));
    g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uTex: { value: null } }]),
      vertexShader: /* glsl */ `
        attribute vec3 aO, aV;
        attribute vec4 aL, aM;
        uniform float uT;
        uniform float uGate[10];
        uniform vec2 uWindDir;
        varying float vA, vTone;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          float gate = uGate[int(aM.x + 0.5)];
          if (gate < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float age = mod(uT + aL.y * aL.x, aL.x), k = age / aL.x;
          vec3 p = aO + aV * age + vec3(uWindDir.x, 0.0, uWindDir.y) * aM.y * age * age * 0.12;
          float s = mix(aL.z, aL.w, sqrt(k));
          float a = aL.y * 6.2832 + age * 0.2;
          vec2 pv = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = p + (right * pv.x + up * pv.y) * s;
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          // gone close to the camera: a big soft puff filling the screen is what costs the most
          float nearFade = smoothstep(1.5, 5.0, -mvPosition.z);
          vA = gate * aM.z * nearFade * smoothstep(0.0, 0.14, k) * (1.0 - smoothstep(0.45, 1.0, k));
          vTone = aM.w;
          vUv = uv;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vA, vTone;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        void main() {
          float alpha = texture2D(uTex, vUv).a * vA;
          if (alpha < 0.004) discard;
          vec3 col = mix(vec3(0.9, 0.93, 0.93), vec3(0.72, 0.69, 0.65), vTone);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    mat.uniforms.uTex.value = puffTexture();
    mat.uniforms.uGate = { value: gh.gate };
    mat.uniforms.uWindDir = { value: new THREE.Vector2(WIND_DIR[0], WIND_DIR[1]) };
    return { geometry: g, material: mat };
  }, [puffs]);
  useFrame(() => void (material.uniforms.uT.value = gh.t));
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
