import { REAL } from "../real/flag";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { distToLine, distToTrack, offsetLine, road, roadWidth, shoulderWidth, trackList, trackWidth, vergeWidth } from "./layout";
import { heightAt } from "./terrain";
import { GROUND_CARDS, groundAlpha, groundCardsTexture, rng, tuftGeometry } from "./Wheat";
import { wind, windGLSL } from "./wind";

/** A clump of rough verge grass on a canvas: blades, a few seed heads and the odd wildflower. */
export function grassTexture() {
  const W = 256, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(21);
  for (let i = 0; i < 70; i++) {
    const x0 = W * (0.08 + r() * 0.84);
    const h = H * (0.35 + r() * 0.6);
    const lean = (r() - 0.5) * W * 0.3;
    const dry = r() < 0.35;
    const l = 0.6 + r() * 0.5;
    g.strokeStyle = dry ? `rgb(${Math.round(176 * l)},${Math.round(160 * l)},${Math.round(98 * l)})` : `rgb(${Math.round(92 * l)},${Math.round(128 * l)},${Math.round(52 * l)})`;
    g.lineWidth = 1.4 + r() * 2;
    g.beginPath();
    g.moveTo(x0, H);
    g.quadraticCurveTo(x0 + lean * 0.3, H - h * 0.6, x0 + lean, H - h);
    g.stroke();
    if (r() < 0.12) {
      // seed head
      g.fillStyle = `rgb(${Math.round(190 * l)},${Math.round(170 * l)},${Math.round(120 * l)})`;
      g.beginPath();
      g.ellipse(x0 + lean, H - h, 2.2, 7, 0, 0, Math.PI * 2);
      g.fill();
    } else if (r() < 0.05) {
      // a small white or yellow flower
      g.fillStyle = r() < 0.5 ? "#f2efe2" : "#e8c64a";
      g.beginPath();
      g.arc(x0 + lean, H - h, 3.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Rough grass along both verges of every farm track. */
export function Verges() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(tuftGeometry, []);
  const { count, matrices } = useMemo(() => {
    const r = rng(33);
    const m: number[] = [];
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const inner = trackWidth / 2 + 0.2, outer = trackWidth / 2 + vergeWidth;
    for (const track of trackList)
      for (let k = 0; k < 9; k++) {
        // lanes across the verge on both sides (plus a sparse strip down the middle of the track)
        const off = k < 8 ? (inner + ((k % 4) + r()) * ((outer - inner) / 4)) * (k < 4 ? 1 : -1) : 0;
        const line = offsetLine(track, off);
        for (let i = 0; i < line.length - 1; i++) {
          const [ax, az] = line[i], [bx, bz] = line[i + 1];
          const len = Math.hypot(bx - ax, bz - az);
          const spacing = k === 8 ? 1.8 : 0.6;
          for (let d = 0; d < len; d += spacing * (0.6 + r() * 0.8)) {
            const t = d / len;
            const x = ax + (bx - ax) * t + (r() - 0.5) * 0.5, z = az + (bz - az) * t + (r() - 0.5) * 0.5;
            // no grass on the dirt where another track crosses
            if (k < 8 && distToTrack(x, z) < inner - 0.1) continue;
            // nor on the country road where the tracks meet it
            if (distToLine(x, z, road) < roadWidth / 2 + shoulderWidth + 1) continue;
            const h = k === 8 ? 0.18 + r() * 0.15 : 0.35 + r() * 0.55;
            q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI);
            mx.compose(v.set(x, heightAt(x, z) - 0.03, z), q, s.set(0.7 + r() * 0.6, h, 0.7 + r() * 0.6));
            m.push(...mx.elements);
          }
        }
      }
    return { count: m.length / 16, matrices: new Float32Array(m) };
  }, []);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    mesh.instanceMatrix.array.set(matrices);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: GROUND_CARDS ? groundCardsTexture() : grassTexture(), alphaTest: GROUND_CARDS ? 0.01 : 0.4, side: THREE.DoubleSide, roughness: 0.8 });
    // from the air, straw-dry tufts and not dark flakes
    if (REAL) m.color.setRGB(...((GROUND_CARDS ? [1.1, 1.0, 0.55] : [1.9, 1.62, 1.05]) as [number, number, number]));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind.uniforms.uTime;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uTime;\n${windGLSL}`)
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.6));")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          ${GROUND_CARDS ? "vMapUv.x = (vMapUv.x + floor(fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453) * 4.0)) / 8.0;" : ""}
          float gust = gustAt(ip.xz, uTime);
          transformed.x += (gust * 0.2 + 0.04) * uv.y * uv.y;`,
        );
      if (GROUND_CARDS)
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uTime;")
          .replace("#include <alphatest_fragment>", `${groundAlpha}#include <alphatest_fragment>`);
    };
    return m;
  }, []);

  return <instancedMesh ref={ref} args={[geometry, material, count]} receiveShadow />;
}
