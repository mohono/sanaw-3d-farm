import { useLayoutEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { farmClock } from "../kit/clock";
import { sunDirection } from "../land/SkyDome";
import { rng } from "../land/Wheat";

// Dust and chaff: soft puffs on a GPU ring buffer. The CPU only writes a particle when it is
// born (where, when, its first push, how long it lives, how big it grows); where it is after
// that is worked out in the vertex shader from the farm clock: its push dies away, the shared
// wind (wind.ts blows along (0.8, 0.6)) carries it off, it rises a little as it spreads and
// thins. Seen against this low sun the dust lights up, so puffs between the camera and the
// sun are drawn brighter.

const N = 1536;
/** Wind drift, m/s. */
const WIND = new THREE.Vector3(0.8, 0, 0.6).multiplyScalar(2.2);

let head = 0;
let spawn: THREE.InstancedBufferAttribute | null = null, vel: THREE.InstancedBufferAttribute | null = null, size: THREE.InstancedBufferAttribute | null = null, tone: THREE.InstancedBufferAttribute | null = null;
const r = rng(808);

/**
 * Release one puff at (x, y, z) with a first push (vx, vy, vz), living `life` seconds and
 * growing from s0 to s1 metres across; `shade` 0–1 picks dust (0) to pale chaff (1), 2 is water mist.
 */
export function emitDust(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, shade = 0) {
  if (!spawn || !vel || !size || !tone) return;
  const i = head;
  head = (head + 1) % N;
  spawn.setXYZW(i, x, y, z, farmClock.t);
  vel.setXYZW(i, vx, vy, vz, life);
  size.setXYZ(i, s0, s1, r());
  tone.setX(i, shade);
  for (const a of [spawn, vel, size, tone]) a.needsUpdate = true;
}

/** A cloudy puff: a few soft blobs together, so no two puffs read as the same disc. */
function puffTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rr = rng(5);
  for (let k = 0; k < 7; k++) {
    const x = S / 2 + (rr() - 0.5) * S * 0.35, y = S / 2 + (rr() - 0.5) * S * 0.35, rad = S * (0.18 + rr() * 0.2);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, "rgba(255,255,255,0.55)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(c);
}

export function Dust() {
  const { geometry, material } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    g.setAttribute("aSpawn", new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-1e6), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aVel", new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aTone", new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = N;
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uTime: { value: 0 }, uWind: { value: WIND }, uSun: { value: sunDirection() }, uTex: { value: null } },
      ]),
      vertexShader: /* glsl */ `
        attribute vec4 aSpawn, aVel;
        attribute vec3 aSize;
        attribute float aTone;
        uniform float uTime;
        uniform vec3 uWind, uSun;
        varying float vA, vSun, vTone;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          float age = uTime - aSpawn.w, k = age / aVel.w;
          if (age < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = (1.0 - exp(-age * 1.4)) / 1.4;
          vec3 p = aSpawn.xyz + aVel.xyz * drag + uWind * age * (0.35 + 0.65 * k) + vec3(0.0, 0.22 * age, 0.0);
          float s = mix(aSize.x, aSize.y, sqrt(k));
          float a = aSize.z * 6.2832 + age * 0.25;
          vec2 pv = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = p + (right * pv.x + up * pv.y) * s;
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vA = smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.4, 1.0, k));
          vSun = pow(max(dot(normalize(wp - cameraPosition), uSun), 0.0), 5.0);
          vTone = aTone;
          vUv = uv;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vA, vSun, vTone;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        void main() {
          float mist = step(1.5, vTone);
          float alpha = texture2D(uTex, vUv).a * vA * mix(mix(0.26, 0.32, vTone), 0.2, mist);
          if (alpha < 0.003) discard;
          // earthy dust, paler chaff; lit up a little when the low sun is behind it
          vec3 col = mix(mix(vec3(0.5, 0.43, 0.33), vec3(0.66, 0.58, 0.42), min(vTone, 1.0)), vec3(0.82, 0.86, 0.88), mist) * (0.75 + 0.9 * vSun);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    m.uniforms.uTex.value = puffTexture();
    return { geometry: g, material: m };
  }, []);

  // emitDust writes into the buffers of the geometry actually drawn (React may build it twice)
  useLayoutEffect(() => {
    spawn = geometry.getAttribute("aSpawn") as THREE.InstancedBufferAttribute;
    vel = geometry.getAttribute("aVel") as THREE.InstancedBufferAttribute;
    size = geometry.getAttribute("aSize") as THREE.InstancedBufferAttribute;
    tone = geometry.getAttribute("aTone") as THREE.InstancedBufferAttribute;
  }, [geometry]);
  useFrame(() => void (material.uniforms.uTime.value = farmClock.t));
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}
