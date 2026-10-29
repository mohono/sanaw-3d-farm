import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ground } from "./config";
import { fieldMaps, nearRect, STEP } from "./fieldMap";
import { heightAt } from "./terrain";
import { rng, tuftGeometry, wheatTexture } from "./Wheat";
import { wind, windGLSL } from "./wind";

// Close-up detail that follows the camera: a square of instanced tufts centred under the
// camera, snapped to a world grid so nothing swims. Each tuft looks up the field map to find
// what it stands on (wheat, meadow, orchard grass, stubble) and the height map for where, so
// the whole patch is placed on the GPU. It only appears when the camera is low.

/** Ground height over the hand-drawn area, baked at 2 m per texel (bilinear filtered). */
let heightTex: THREE.DataTexture | null = null;
function heightTexture() {
  if (heightTex) return heightTex;
  const res = 2;
  const w = Math.ceil(nearRect.w / res) + 1, d = Math.ceil(nearRect.d / res) + 1;
  const data = new Uint16Array(w * d);
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w; i++) data[j * w + i] = THREE.DataUtils.toHalfFloat(heightAt(nearRect.x0 + i * res, nearRect.z0 + j * res));
  heightTex = new THREE.DataTexture(data, w, d, THREE.RedFormat, THREE.HalfFloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;
  return heightTex;
}

/** A full clump of grass blades: dense and broad enough that it survives the texture's distant mip levels. */
function clumpTexture() {
  const W = 256, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(44);
  for (let i = 0; i < 150; i++) {
    const x0 = W * (0.1 + r() * 0.8);
    const h = H * (0.45 + r() * 0.55);
    const lean = (r() - 0.5) * W * 0.35;
    const dry = r() < 0.25;
    const l = 0.85 + r() * 0.4;
    g.strokeStyle = dry ? `rgb(${Math.round(190 * l)},${Math.round(176 * l)},${Math.round(112 * l)})` : `rgb(${Math.round(118 * l)},${Math.round(160 * l)},${Math.round(62 * l)})`;
    g.lineWidth = 3 + r() * 4;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x0, H);
    g.quadraticCurveTo(x0 + lean * 0.3, H - h * 0.6, x0 + lean, H - h);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Kind = "wheat" | "grass";

const SPECS: Record<Kind, { spacing: number; radius: number; showBelow: number }> = {
  // dense standing crop
  wheat: { spacing: 0.45, radius: 17, showBelow: 24 },
  // meadow, orchard alleys, verges, stubble
  grass: { spacing: 0.5, radius: 22, showBelow: 28 },
};

function Patch({ kind }: { kind: Kind }) {
  const spec = SPECS[kind];
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uCenter: { value: new THREE.Vector2() },
      uCam: { value: new THREE.Vector3() },
      uRadius: { value: spec.radius },
      uNear: { value: fieldMaps().near },
      uHeight: { value: heightTexture() },
      uRect: { value: new THREE.Vector4(nearRect.x0, nearRect.z0, nearRect.w, nearRect.d) },
      uTime: wind.uniforms.uTime,
    }),
    [spec.radius],
  );

  const geometry = useMemo(() => {
    const base = tuftGeometry();
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    for (const k of ["position", "normal", "uv"]) g.setAttribute(k, base.getAttribute(k));
    const n = Math.ceil((spec.radius * 2) / spec.spacing);
    const off = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        off[(j * n + i) * 2] = (i - n / 2) * spec.spacing;
        off[(j * n + i) * 2 + 1] = (j - n / 2) * spec.spacing;
      }
    g.setAttribute("aOffset", new THREE.InstancedBufferAttribute(off, 2));
    g.instanceCount = n * n;
    return g;
  }, [spec]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: kind === "wheat" ? wheatTexture() : clumpTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 });
    const ids = kind === "wheat" ? [ground.wheat] : [ground.meadow, ground.orchard, ground.stubble];
    // the shader differs per kind; three.js would otherwise share one compiled program between them
    m.customProgramCacheKey = () => `detail-${kind}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute vec2 aOffset;
          uniform vec2 uCenter;
          uniform vec3 uCam;
          uniform float uRadius, uTime;
          uniform sampler2D uNear, uHeight;
          uniform vec4 uRect;
          varying float vH;
          varying vec3 vTint;
          ${windGLSL}
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
        )
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif")
        .replace(
          "#include <begin_vertex>",
          `vec2 wp = uCenter + aOffset;
          vec2 cell = floor(wp / ${spec.spacing.toFixed(3)} + 0.5);
          wp += (vec2(hash(cell), hash(cell + 17.0)) - 0.5) * ${spec.spacing.toFixed(3)} * 1.1;
          vec2 uvMap = vec2((wp.x - uRect.x) / uRect.z, 1.0 - (wp.y - uRect.y) / uRect.w);
          float rv = texture2D(uNear, uvMap).r * 255.0;
          float type = floor(rv / ${STEP.toFixed(1)} + 0.5);
          if (abs(rv - type * ${STEP.toFixed(1)}) > 4.0) type = 0.0;
          float keep = 0.0;
          ${ids.map((id) => `if (abs(type - ${id.toFixed(1)}) < 0.5) keep = 1.0;`).join("\n          ")}
          float inside = step(0.0, uvMap.x) * step(uvMap.x, 1.0) * step(0.0, uvMap.y) * step(uvMap.y, 1.0);
          // thin out toward the patch edge so its border never shows
          float d = distance(wp, uCam.xz);
          float fade = 1.0 - smoothstep(uRadius * 0.55, uRadius * 0.95, d);
          keep *= inside * step(hash(cell + 3.0), fade * 1.6);
          float stubble = abs(type - ${ground.stubble.toFixed(1)}) < 0.5 ? 1.0 : 0.0;
          float height = ${kind === "wheat" ? "0.9 + hash(cell + 5.0) * 0.25" : "mix(0.28 + hash(cell + 5.0) * 0.4, 0.12 + hash(cell + 5.0) * 0.06, stubble)"};
          vTint = ${kind === "wheat" ? "vec3(1.0)" : "mix(vec3(1.15, 1.2, 0.95), vec3(1.5, 1.25, 0.78), stubble)"};
          float ang = hash(cell + 9.0) * 6.2831853;
          // shrink toward the patch edge too, so it melts into the painted ground
          vec3 local = position * vec3(1.0, height * (0.25 + 0.75 * fade), 1.0) * keep;
          local.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * local.xz;
          float gust = gustAt(wp, uTime);
          vH = uv.y;
          local.x += (gust * 0.16 + 0.05) * vH * vH * keep;
          local.y -= abs(gust) * 0.04 * vH * vH * keep;
          vec2 huv = (wp - uRect.xy) / uRect.zw;
          vec3 transformed = vec3(wp.x, texture2D(uHeight, huv).r - 0.04, wp.y) + local;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vH;\nvarying vec3 vTint;")
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= vTint * mix(0.9, 1.15, smoothstep(0.1, 0.9, vH));")
        // both faces of a blade keep the upward normal (three.js would flip it on the back face)
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    };
    return m;
  }, [kind, spec, uniforms]);

  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const above = camera.position.y - heightAt(camera.position.x, camera.position.z);
    m.visible = above < spec.showBelow;
    if (!m.visible) return;
    // centre the patch a little ahead of the camera, where the eye looks, snapped to the grid
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const ahead = THREE.MathUtils.clamp(spec.radius * 0.45, 0, spec.radius) * Math.hypot(dir.x, dir.z);
    const g = spec.spacing * 8;
    uniforms.uCenter.value.set(Math.round((camera.position.x + dir.x * ahead) / g) * g, Math.round((camera.position.z + dir.z * ahead) / g) * g);
    uniforms.uCam.value.copy(camera.position);
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} receiveShadow visible={false} />;
}

export function DetailPatches() {
  return (
    <group>
      <Patch kind="wheat" />
      <Patch kind="grass" />
    </group>
  );
}
