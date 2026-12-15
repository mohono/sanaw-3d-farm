import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { prism, tint, V } from "../kit/geo";
import { dock, pond, pondCentre, reservoir } from "./layout";
import { pondTime } from "./pondClock";
import { pondPhase } from "./pondSim";
import { flight, makeLeaders, population, sinceRise, steer, swim, throws, tip } from "./fishSim";

const surface = reservoir.water;
const { lerp } = THREE.MathUtils;
const fishCount = population.length;
const countPerThrow = 48;
const pondBounds = new THREE.Box3(V(pond.x0, 0, pond.z0), V(pond.x1, surface + 3, pond.z1));

function shoal() {
  const shape = mergeGeometries([
    tint(new THREE.SphereGeometry(1, 12, 7).scale(0.31, 0.102, 0.078), "#bfab7b"),
    tint(new THREE.SphereGeometry(1, 10, 5).scale(0.27, 0.046, 0.067).translate(0.018, 0.063, 0), "#555e45"),
    tint(prism([[-0.22, 0], [-0.46, 0.13], [-0.41, 0], [-0.46, -0.13]], 0.018, 0, 0.003), "#d19448"),
    tint(prism([[0.08, 0.07], [0, 0.155], [-0.15, 0.07]], 0.015, 0, 0), "#886339"),
    ...[-1, 1].flatMap(side => [
      tint(new THREE.SphereGeometry(0.016, 5, 3).translate(0.202, 0.026, side * 0.057), "#131916"),
      tint(new THREE.SphereGeometry(1, 6, 3).scale(0.09, 0.012, 0.039).rotateY(0.56 * side).translate(0.02, -0.024, side * 0.092), "#cb8d50"),
    ]),
  ]);
  const middle = mergeGeometries([
    tint(new THREE.SphereGeometry(1, 7, 4).scale(0.315, 0.1, 0.083), "#998960"),
    tint(prism([[-0.22, 0], [-0.46, 0.13], [-0.41, 0], [-0.46, -0.13]], 0.018, 0, 0), "#af813e"),
  ]);
  const silhouette = new THREE.BufferGeometry();
  silhouette.setAttribute("position", new THREE.Float32BufferAttribute([
    .33,0,0, .08,0,-.11, -.28,0,0, .33,0,0, -.28,0,0, .08,0,.11,
    -.23,0,0, -.46,0,-.1, -.46,0,.1,
  ], 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 });
  const time = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.swimTime = time;
    shader.vertexShader = "uniform float swimTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      // Body size is stable when an instance moves between detail batches.
      float size = length(instanceMatrix[0].xyz);
      float beat = swimTime*(12.5-3.1*size) + size*135.;
      transformed.z += (.085+.026*sin(beat*.13))*smoothstep(-.14,.46,-position.x)*sin(beat+position.x*7.);
      transformed.y += .02*sin(beat*.55)*smoothstep(.07,.135,abs(position.z));
    `);
  };
  // Reuse vertices after tinting so adjacent triangles share the swim calculation.
  return { shape: mergeVertices(shape), middle: mergeVertices(middle), silhouette, material, time };
}

function finish(batch: THREE.InstancedMesh) {
  batch.visible = batch.count > 0;
  if (!batch.visible) return;
  batch.instanceMatrix.needsUpdate = true;
  if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
}

export function Fish({ low }: { low: boolean }) {
  const near = useRef<THREE.InstancedMesh>(null), mid = useRef<THREE.InstancedMesh>(null), far = useRef<THREE.InstancedMesh>(null);
  const pellets = useRef<THREE.InstancedMesh>(null), rings = useRef<THREE.InstancedMesh>(null);
  const shadows = useRef<THREE.InstancedMesh>(null), drops = useRef<THREE.InstancedMesh>(null);
  const { shape, middle, silhouette, material, time } = useMemo(shoal, []);
  const [now, next, event] = useMemo(() => [makeLeaders(), makeLeaders(), makeLeaders()], []);
  const color = useMemo(() => new THREE.Color(), []);
  const tilt = useMemo(() => new THREE.Matrix4(), []);
  const view = useMemo(() => new THREE.Frustum(), []);
  const shadow = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 v;
      void main() {
        v = uv*2.-1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x,0.,-position.y,1.);
      }`,
    fragmentShader: `varying vec2 v;
      void main(){ gl_FragColor=vec4(.001,.017,.024,.52*pow(max(0.,1.-dot(v,v)),2.)); }`,
  }), []);
  // Widen and fade two broken crests from the point where a fish surfaced.
  const ripple = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 v; varying float fade;
      void main() {
        v = uv * 2. - 1.;
        fade = 1. - smoothstep(.18, .87, instanceMatrix[0].x);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x,0.,-position.y,1.);
      }`,
    fragmentShader: `
      varying vec2 v; varying float fade;
      void main() {
        float a = atan(v.y,v.x);
        float r = length(v) + .022*sin(7.*a+fade*3.) + .009*cos(19.*a);
        float crest = 1. - smoothstep(.005,.046,abs(r-.89));
        float inner = 1. - smoothstep(0.,.065,abs(r-.65));
        float glint = .65 + .22*sin(5.*a) + .13*cos(13.*a+fade);
        gl_FragColor = vec4(.74,.97,.94,(.32*crest + .13*inner)*glint*fade);
      }`,
  }), []);
  const [p, q, m] = useMemo(() => [V(0, 0, 0), V(0, 0, 0), new THREE.Matrix4()] as const, []);
  useFrame(({ camera }) => {
    const t = pondTime(), phase = pondPhase(t);
    const close = near.current!, middleFish = mid.current!, distant = far.current!;
    const shade = shadows.current!, feed = pellets.current!, ripples = rings.current!, splash = drops.current!;
    const eye = camera.position;
    const range = Math.hypot(eye.x - pondCentre.x, eye.z - pondCentre.z, eye.y);
    // Positions are a function of time, so offscreen schools can skip frames.
    close.count = middleFish.count = distant.count = shade.count = feed.count = ripples.count = splash.count = 0;
    view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (range > 640 || !view.intersectsBox(pondBounds)) return;
    time.value = t;
    const dt = 0.065;
    steer(now, t);
    steer(next, t + dt);
    const nextPhase = pondPhase(t + dt);
    const nearRange = low ? 10 : 18, midRange = low ? 34 : 62;
    for (const f of population) {
      swim(p, f, now, t, phase);
      const distance = eye.distanceTo(p);
      // Keep swimmers clear of the underwater inspection lens.
      if (distance < 1.15) continue;
      swim(q, f, next, t + dt, nextPhase).sub(p);
      const yaw = -Math.atan2(q.z, q.x);
      const depth = surface - p.y;
      const batch = distance < nearRange ? close : distance < midRange ? middleFish : distant;
      // Preserve contrast as the projected width falls below one pixel.
      const aerial = THREE.MathUtils.smoothstep(distance, 45, 205);
      const size = f.size * (1 + aerial * 0.64);
      const pitch = THREE.MathUtils.clamp(q.y * 3, -0.3, 0.3);
      m.makeRotationY(yaw);
      if (batch === close) m.multiply(tilt.makeRotationZ(pitch));
      m.scale(q.set(size, size, size * (1 + aerial * 0.86))).setPosition(p);
      const index = batch.count++;
      batch.setMatrixAt(index, m);
      if (batch === distant) {
        const glint = Math.max(0, Math.sin(yaw + t * 0.45 + f.phase)) ** 6 * (1 - depth);
        color.setRGB(.009 + glint * .68, .029 + glint * .77, .035 + glint * .64);
      } else {
        const light = 1.25 - depth * 1.15;
        color.setRGB(light * (0.62 + f.tone * 0.68), light, light * (1.3 - f.tone * 0.8) + depth * 0.25);
      }
      batch.setColorAt(index, color);
      const width = f.size * (0.48 + 2.5 * aerial);
      shade.setMatrixAt(shade.count++, m.makeRotationY(yaw).scale(q.set(width * 2, 1, width))
        .setPosition(p.x + 0.14, surface - 0.99, p.z + 0.18));

      if (!f.breaksSurface || distance > 92) continue;
      const age = sinceRise(f, t, phase);
      if (age >= 1.32) continue;
      const start = t - age;
      steer(event, start);
      swim(p, f, event, start, pondPhase(start));
      const scale = 0.1 + age * 0.59;
      ripples.setMatrixAt(ripples.count++, m.makeScale(scale, 1, scale).setPosition(p.x, surface + 0.02, p.z));
      if (age < 0.36 && distance < 30) {
        for (let k = 0; k < (low ? 3 : 7); k++) {
          const a = k * 2.4 + f.phase, u = age / 0.36, r = u * (0.15 + k * 0.035);
          splash.setMatrixAt(splash.count++, m.makeScale(0.014, 0.023, 0.014)
            .setPosition(p.x + r * Math.cos(a), surface + (0.45 + 0.2 * Math.sin(a)) * u * (1 - u), p.z + r * Math.sin(a)));
        }
      }
    }

    if (Math.hypot(eye.x - tip, eye.z - dock.z, eye.y) < 70) {
      for (const shot of throws) {
        const age = phase - shot.time;
        if (age < 0 || age > flight + 0.85) continue;
        for (let i = 0; i < countPerThrow; i += low ? 2 : 1) {
          const elapsed = age - i * 0.006;
          if (elapsed < 0 || elapsed > flight + 0.55) continue;
          const u = Math.min(1, elapsed / flight), a = i * 2.4 + shot.time, radius = Math.sqrt(i / countPerThrow) * 1.8;
          const x = lerp(tip + 0.24, shot.x + radius * Math.cos(a), u);
          const z = lerp(dock.z, shot.z + radius * Math.sin(a), u);
          const y = surface + (1 - u) * (0.95 + 3.63 * u);
          const size = (0.021 + 0.006 * Math.sin(i)) * (1 - THREE.MathUtils.smoothstep(elapsed, flight, flight + 0.55));
          feed.setMatrixAt(feed.count++, m.makeScale(size, size, size).setPosition(x, y, z));
        }
      }
    }
    for (const batch of [close, middleFish, distant, shade, feed, ripples, splash]) finish(batch);
  });
  return (
    <group name="fish-feeding">
      <instancedMesh name="shoal" ref={near} args={[shape, material, fishCount]} frustumCulled={false} />
      <instancedMesh name="shoal-mid" ref={mid} args={[middle, material, fishCount]} frustumCulled={false} />
      <instancedMesh name="shoal-distant" ref={far} args={[silhouette, undefined, fishCount]} frustumCulled={false}>
        <meshBasicMaterial side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh name="school-shadows" ref={shadows} args={[undefined, shadow, fishCount]} renderOrder={-1} frustumCulled={false}>
        <planeGeometry />
      </instancedMesh>
      <instancedMesh name="feed-pellets" ref={pellets} args={[undefined, undefined, countPerThrow * 4]} frustumCulled={false}>
        <icosahedronGeometry /><meshStandardMaterial color="#e2a04b" />
      </instancedMesh>
      <instancedMesh name="surface-ripples" ref={rings} args={[undefined, ripple, fishCount / 5 + 16]} frustumCulled={false} renderOrder={3}>
        <planeGeometry args={[2, 2]} />
      </instancedMesh>
      <instancedMesh name="fish-splashes" ref={drops} args={[undefined, undefined, 256]} frustumCulled={false}>
        <octahedronGeometry /><meshBasicMaterial color="#b4e8e7" />
      </instancedMesh>
    </group>
  );
}
