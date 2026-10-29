import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { rng } from "./Wheat";

// One loose flock of rooks wheeling over the farm: the flock drifts along a slow looping path
// that crosses the view now and then, each bird circling inside it on its own orbit. Wings
// beat in the vertex shader, with stretches of gliding.

const COUNT = 20;

/** A bird facing +z, wings along x; the `wing` attribute is how far out along the wing a vertex sits. */
function birdGeometry() {
  // prettier-ignore
  const p = [
    // body
    0, 0, 0.32,   0.07, 0, 0,   -0.07, 0, 0,
    0.07, 0, 0,   0, 0, -0.26,  -0.07, 0, 0,
    // wings: broad inner part, swept tip
    -0.06, 0, 0.1,  -0.6, 0, -0.04,  -0.06, 0, -0.1,
    0.06, 0, 0.1,   0.06, 0, -0.1,   0.6, 0, -0.04,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("wing", new THREE.Float32BufferAttribute(p.filter((_, i) => i % 3 === 0).map((x) => Math.max(0, Math.abs(x) - 0.06) / 0.54), 1));
  g.computeVertexNormals();
  return g;
}

export function Birds() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const time = useMemo(() => ({ value: 0 }), []);
  const { geometry, birds } = useMemo(() => {
    const r = rng(512);
    const birds = Array.from({ length: COUNT }, () => ({
      radius: 4 + r() * 14,
      speed: 0.32 + r() * 0.28,
      angle: r() * Math.PI * 2,
      lift: (r() - 0.5) * 8,
      bob: r() * 6,
      size: 1.1 + r() * 0.3,
    }));
    const g = birdGeometry();
    g.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: COUNT }, () => r() * 50)), 1));
    return { geometry: g, birds };
  }, []);

  const material = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: "#262624", side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nattribute float wing;\nattribute float aPhase;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          // flap for a few beats, then glide with the wings held slightly up
          float beating = smoothstep(-0.2, 0.3, sin(uTime * 0.45 + aPhase));
          float flap = mix(0.18, sin(uTime * 8.5 + aPhase * 3.0) * 0.75, beating);
          transformed.y += wing * 0.55 * flap;
          transformed.x *= 1.0 - wing * abs(flap) * 0.18;`,
        );
    };
    return m;
  }, [time]);

  const mx = useMemo(() => new THREE.Matrix4(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const a = useMemo(() => new THREE.Vector3(), []);
  const b = useMemo(() => new THREE.Vector3(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);

  /** Where bird i is at time t: the flock's looping path plus the bird's own circle. */
  const place = (out: THREE.Vector3, i: number, t: number) => {
    const bird = birds[i];
    const ang = bird.angle + t * bird.speed;
    return out.set(
      280 * Math.sin(t * 0.045) + Math.cos(ang) * bird.radius,
      58 + 12 * Math.sin(t * 0.11) + bird.lift + Math.sin(t * 0.7 + bird.bob) * 1.2,
      -110 + 170 * Math.sin(t * 0.029 + 1) + Math.sin(ang) * bird.radius * 0.8,
    );
  };

  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const t = s.clock.elapsedTime;
    time.value = t;
    for (let i = 0; i < COUNT; i++) {
      place(a, i, t);
      place(b, i, t + 0.15);
      // face the way it is flying (Matrix4.lookAt points +z from the second point to the first)
      mx.lookAt(b, a, up);
      mx.scale(scale.setScalar(birds[i].size));
      mx.setPosition(a);
      m.setMatrixAt(i, mx);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, COUNT]} frustumCulled={false} />;
}
