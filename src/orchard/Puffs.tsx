import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { rng } from "../land/Wheat";
import { sunDirection } from "../land/SkyDome";
import { WIND_DIR } from "../land/wind";
import { emitFwd, emitPos, orch } from "./work";

// Soft puffs for what's in the air here: the sprayer's mist, the mower's chaff, the filters'
// backflush. They take nothing from the harvest's dust buffer and no CPU per puff: every puff loops
// for ever in the vertex shader. A moving emitter's puffs each remember nothing: since a machine
// goes straight along an alley, where it was `age` seconds ago is simply where it is now, less its
// speed × age along its heading. (On a turn the gate is shut, so that shortcut never shows.)
// Local offsets are (right, up, ahead) of the emitter; a fixed emitter has its heading along +x, so
// world offsets go in as (z, y, x).

export type PuffSpec = { e: number; o: number[]; v: number[]; life: number; s0: number; s1: number; wind: number; alpha: number; tone: number };

const r = rng(4242);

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

export function Puffs({ puffs }: { puffs: PuffSpec[] }) {
  const { geometry, material } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const n = puffs.length;
    const o = new Float32Array(n * 3), v = new Float32Array(n * 3), l = new Float32Array(n * 4), m = new Float32Array(n * 4), e = new Float32Array(n);
    puffs.forEach((p, i) => {
      o.set(p.o, i * 3);
      v.set(p.v, i * 3);
      l.set([p.life, r(), p.s0, p.s1], i * 4);
      m.set([p.wind, p.alpha, p.tone, 0], i * 4);
      e[i] = p.e;
    });
    g.setAttribute("aO", new THREE.InstancedBufferAttribute(o, 3));
    g.setAttribute("aV", new THREE.InstancedBufferAttribute(v, 3));
    g.setAttribute("aL", new THREE.InstancedBufferAttribute(l, 4));
    g.setAttribute("aM", new THREE.InstancedBufferAttribute(m, 4));
    g.setAttribute("aE", new THREE.InstancedBufferAttribute(e, 1));
    g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uTex: { value: null } }]),
      vertexShader: /* glsl */ `
        attribute vec3 aO, aV;
        attribute vec4 aL, aM;
        attribute float aE;
        uniform float uT;
        uniform float uGate[4];
        uniform vec3 uPos[4];
        uniform vec4 uFwd[4];
        uniform vec3 uSun;
        uniform vec2 uWindDir;
        varying float vA, vTone, vSun;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          int e = int(aE + 0.5);
          float gate = uGate[e];
          if (gate < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float age = mod(uT + aL.y * aL.x, aL.x), k = age / aL.x;
          vec3 fw = uFwd[e].xyz, rt = vec3(-fw.z, 0.0, fw.x), up = vec3(0.0, 1.0, 0.0);
          float drag = (1.0 - exp(-age * 1.1)) / 1.1;
          vec3 p = uPos[e] - fw * uFwd[e].w * age + rt * aO.x + up * aO.y + fw * aO.z + (rt * aV.x + up * aV.y + fw * aV.z) * drag + vec3(uWindDir.x, 0.0, uWindDir.y) * aM.x * age * age * 0.12;
          float s = mix(aL.z, aL.w, sqrt(k));
          float a = aL.y * 6.2832 + age * 0.2;
          vec2 pv = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 vup = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = p + (right * pv.x + vup * pv.y) * s;
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          // gone close to the camera: a big soft puff filling the screen is what costs the most
          float nearFade = smoothstep(1.5, 6.0, -mvPosition.z);
          vA = gate * aM.y * nearFade * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.45, 1.0, k));
          vTone = aM.z;
          vSun = pow(max(dot(normalize(wp - cameraPosition), uSun), 0.0), 4.0);
          vUv = uv;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vA, vTone, vSun;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        void main() {
          float alpha = texture2D(uTex, vUv).a * vA;
          if (alpha < 0.004) discard;
          // 0 spray mist, 1 mown grass, 2 clean water; lit up by the low sun behind them
          vec3 col = vTone < 0.5 ? vec3(0.76, 0.8, 0.78) : vTone < 1.5 ? vec3(0.42, 0.44, 0.22) : vec3(0.9, 0.93, 0.95);
          col *= 0.74 + vec3(1.0, 0.84, 0.6) * vSun * 0.5;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    mat.uniforms.uTex.value = puffTexture();
    mat.uniforms.uGate = { value: orch.gate };
    mat.uniforms.uPos = { value: emitPos };
    mat.uniforms.uFwd = { value: emitFwd };
    mat.uniforms.uSun = { value: sunDirection() };
    mat.uniforms.uWindDir = { value: new THREE.Vector2(WIND_DIR[0], WIND_DIR[1]) };
    return { geometry: g, material: mat };
  }, [puffs]);
  useFrame(() => void (material.uniforms.uT.value = orch.t));
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
