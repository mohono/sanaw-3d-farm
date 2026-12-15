import { PondLab } from "./PondLab";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { building, rail, slabM, vcyl, type SP } from "../kit/build";
import { box3, drum, Parts, tube, V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import type { Tier } from "../perf";
import { aerators, dock, feedYard, reservoir } from "./layout";
import { pondTime } from "./pondClock";
import { pondAt, pondPhase } from "./pondSim";
import { Fish } from "./Fish";
import { PondScreen } from "./PondScreen";

const deck = reservoir.crest + 0.06;
const feeder = dock.x + dock.length - 0.65;
const screen = dock.x + 5.2;

// Local heights measured from the machinery pad, on the same datum as the pond liner.
function shore(p: SP) {
  const x = dock.x, z = dock.z, end = x + dock.length;
  const store = feedYard.x0 + 8;
  building(p, store, store + 12, z - 17, z - 9, 0, 3.6, 1.3, true);
  p.add("concrete", slabM(store - 1, store + 13, -0.3, 0.04, z - 18, z - 6));
  for (const dx of [0, 6, 12]) p.add("frame", vcyl(store + dx, z - 9, 0, 3.6, 0.1));
  // Stagger the bags in each stack. Keep the delivery lane to the dock open.
  for (const dx of [1.4, 3.4, 7.5, 9.5]) {
    const sx = store + dx, sz = z - (dx < 6 ? 7.2 : 10.2);
    for (const off of [-0.5, 0, 0.5]) p.add("wood", box3(sx + off - 0.07, sx + off + 0.07, 0.04, 0.2, sz - 0.6, sz + 0.6));
    p.add("wood", box3(sx - 0.69, sx + 0.69, 0.2, 0.25, sz - 0.62, sz + 0.62));
    for (let k = 0; k < 7; k++) for (const side of [-1, 1]) {
      const sack = new THREE.SphereGeometry(1, 10, 7).scale(0.69, 0.15, 0.34).translate(0, 0, side * 0.29);
      p.add(k === 3 ? "teal" : "white", sack.rotateY(k % 2 * Math.PI / 2).translate(sx, 0.36 + k * 0.22, sz));
    }
  }
  // Bank steps, timber pier, cross members and handrails.
  for (let i = 0; i < 16; i++) {
    const a = x - 7 + i * 0.35;
    p.add("concrete", box3(a, a + 0.35, -0.3, deck * (i + 1) / 16, z - 1.3, z + 1.3));
  }
  p.add("wood", box3(x - 1.4, x, deck - 0.08, deck, z - 1.3, z + 1.3));
  for (let i = 0; i < 48; i++) {
    const a = x + i * dock.length / 48;
    p.add("wood", box3(a, a + 0.242, deck - 0.09, deck, z - 1.3, z + 1.3));
  }
  for (const side of [-1, 1]) {
    const edge = z + side * 1.22;
    p.add("galvDark", box3(x, end, deck - 0.26, deck - 0.09, edge - 0.1, edge + 0.1));
    for (let i = 0; i < 4; i++) p.add("galv", vcyl(x + 2.5 + i * 3, edge, 0, deck, 0.09));
    rail(p, [V(x - 7, 0, edge), V(x - 1.4, deck, edge), V(end, deck, edge)], 1, "galv");
    p.add("galv", vcyl(feeder, z + side * 0.46, deck, deck + 1.4, 0.04));
  }
  // Metered hopper, lid, drive and throwing disc above the end of the pier.
  p.add("white", vcyl(feeder, z, deck + 0.55, deck + 1.25, 0.13, 24, 0.56),
    vcyl(feeder, z, deck + 1.25, deck + 1.88, 0.56));
  p.add("teal", vcyl(feeder, z, deck + 1.88, deck + 2.01, 0.61, 24, 0.2),
    box3(feeder - 0.22, feeder + 0.22, deck + 0.18, deck + 0.58, z - 0.24, z + 0.24));
  p.add("galv", tube(V(feeder, deck + 0.4, z), V(end + 0.24, deck + 0.38, z), 0.088),
    vcyl(end + 0.24, z, deck + 0.3, deck + 0.36, 0.2));
  // Water quality cabinet, sunshade, data cable and probes below the north rail.
  const at = z - 1.06;
  p.add("galv", vcyl(screen, at - 0.10, deck, deck + 1.6, 0.065));
  p.add("white", box3(screen - 0.71, screen + 0.71, deck + 1, deck + 1.98, at - 0.22, at + 0.04));
  p.add("teal", box3(screen - 0.78, screen + 0.78, deck + 1.98, deck + 2.04, at - 0.3, at + 0.32));
  p.add("dark", tube(V(x - 1, deck - 0.2, at), V(feeder, deck - 0.2, at), 0.035));
  for (const offset of [-0.4, 0, 0.4]) {
    const px = screen + offset;
    p.add("dark", tube(V(px, deck + 1.1, at - 0.14), V(px, deck + 0.14, at - 0.65), 0.02));
    p.add("blue", vcyl(px, at - 0.65, reservoir.water - 0.55, deck + 0.15, 0.052));
  }
}

function pontoons(p: SP) {
  for (const side of [-1, 1]) {
    const z = side * 2.05;
    p.add("blue", box3(-1.28, 1.28, -0.18, 0.23, z - 0.26, z + 0.26));
    for (const x of [-1.28, 1.28]) p.add("blue", new THREE.SphereGeometry(0.26, 12, 8).scale(1, 0.79, 1).translate(x, 0.025, z));
    for (const x of [-0.67, 0.67]) p.add("galv", box3(x - 0.055, x + 0.055, 0.21, 0.32, -2.13, 2.13));
    p.add("frame", box3(-0.15, 0.15, 0.23, 0.48, z - 0.12, z + 0.12));
  }
  p.add("galvDark", drum(0, 0.39, 0, 0.066, 4.3));
  p.add("galv", box3(-0.79, 0.79, 0.32, 0.4, -0.43, 0.43));
  p.add("teal", box3(-0.56, 0.56, 0.4, 0.83, -0.37, 0.37));
  p.add("white", box3(-0.65, 0.65, 0.83, 0.91, -0.4, 0.4));
  for (let k = 0; k < 5; k++) p.add("dark", box3(0.559, 0.57, 0.48 + k * 0.055, 0.51 + k * 0.055, -0.26, 0.26));
}

function build() {
  const site = new Parts<SiteFinish>(), rotor = new Parts();
  shore(site);
  for (const a of aerators) site.with(new THREE.Matrix4().makeRotationY(a.yaw).setPosition(a.x, reservoir.water, a.z), pontoons);
  for (const z of [-1.55, -0.83, 0.83, 1.55]) {
    rotor.add("wheel", drum(0, 0, z, 0.16, 0.38));
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      rotor.add("wheel", box3(-0.035, 0.035, 0.12, 0.51, z - 0.045, z + 0.045).rotateZ(a),
        box3(-0.036, 0.036, 0.35, 0.61, z - 0.26, z + 0.26).rotateZ(a));
    }
  }
  return { parts: site.build(), wheel: rotor.build().get("wheel")! };
}

// Each motor drives its own widening foam trail.
function wake() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, strength: { value: 1 } },
    vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 v; uniform float time, strength;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(74.7,95.3)))*31415.9); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float x=v.x, z=(v.y-.5)*2.;
        z += .13*x*sin(6.*x-time*.8);
        vec2 p=vec2(16.*x-2.*time,z*8.);
        p += vec2(noise(p*.48), noise(p*.55+3.1)) * 1.7;
        p = mat2(.8,.6,-.6,.8)*p;
        float n=noise(p)+.48*noise(p*3.2)+.32*noise(p*13.);
        float edge=1.-smoothstep(.15,.43,abs(z)-.44*x-.16*n);
        float a=smoothstep(0.,.05,x)*pow(1.-x,1.8)*edge;
        float foam=smoothstep(.54,1.28,n-.24*x);
        gl_FragColor=vec4(mix(vec3(.10,.52,.52),vec3(.98,1.,1.),foam),strength*a*(.52+.48*foam));
      }`,
  });
}

function Paddle({ wheel, index, low }: { wheel: THREE.BufferGeometry; index: number; low: boolean }) {
  const a = aerators[index];
  const foam = useMemo(wake, []);
  const speed = [8.6, 9.3, 9, 8.85][index];
  const rotor = useRef<THREE.Mesh>(null), trail = useRef<THREE.Mesh>(null), spray = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({camera}) => {
    const t = pondTime(), state = pondAt(t), idle = index === 3 && state.resting;
    rotor.current!.rotation.z = (index === 3 ? state.runTime : t) * speed + index;
    const drift = t * speed / 9 + index * 2.37, phase = pondPhase(t);
    foam.uniforms.time.value = drift;
    foam.uniforms.strength.value = index === 3
      ? 1 - THREE.MathUtils.smoothstep(phase, 34, 36) + THREE.MathUtils.smoothstep(phase, 40, 41.6) : 1;
    trail.current!.visible = foam.uniforms.strength.value > 0;
    const drops = spray.current!;
    const range = Math.hypot(camera.position.x - a.x, camera.position.z - a.z, camera.position.y);
    drops.visible = !idle && range < (low ? 42 : 86);
    if (!drops.visible) return;
    for (let i = 0; i < drops.count; i++) {
      const u = THREE.MathUtils.euclideanModulo(drift * (1.35 + (i % 7) * 0.1) + i * 0.618, 1);
      const z = (i % 2 ? 1 : -1) * (i % 4 < 2 ? 0.83 : 1.55);
      matrix.makeScale(0.023, 0.032, 0.02).setPosition(0.4 + (1.5 + i % 9 * 0.16) * u,
        (3.4 + i % 11 * 0.17) * speed / 9 * u * (1 - u), z + Math.sin(i * 83 + index) * (0.25 + 0.36 * u));
      drops.setMatrixAt(i, matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  });
  return (
    <group name="paddlewheel" position={[a.x, reservoir.water, a.z]} rotation-y={a.yaw}>
      <mesh ref={rotor} geometry={wheel} material={siteMaterials().yellow} position-y={0.39} />
      <mesh ref={trail} material={foam} position={[7.4, 0.037, 0]} rotation-x={-Math.PI/2} renderOrder={3}>
        <planeGeometry args={[17, 12]} />
      </mesh>
      <instancedMesh ref={spray} args={[undefined, undefined, low ? 80 : 240]} frustumCulled={false}>
        <octahedronGeometry /><meshBasicMaterial color="#dbffff" />
      </instancedMesh>
    </group>
  );
}

export function Aquaculture({ base, tier }: { base: number; tier: Tier }) {
  const { parts, wheel } = useMemo(build, []);
  const materials = siteMaterials();
  return (
    <group name="aquaculture" position-y={base}>
      {[...parts].map(([key, g]) => <mesh key={key} geometry={g} material={materials[key]} castShadow receiveShadow />)}
      {aerators.map((_, i) => <Paddle key={i} index={i} wheel={wheel} low={tier === "low"} />)}
      <PondScreen position={[screen, deck + 1.49, dock.z - 1.01]} />
      <PondLab base={base} />
      <Fish low={tier === "low"} />
    </group>
  );
}
