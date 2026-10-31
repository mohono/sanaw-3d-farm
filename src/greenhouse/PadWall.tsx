import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { slabM } from "../kit/build";
import { box3, tube, V } from "../kit/geo";
import { rippleNormals } from "../land/Water";
import { gh, ghTime } from "./climate";
import { Near, type Builders } from "../kit/scene";
import { house, pad, partitionX, sump } from "./layout";

// The evaporative pad wall on the back gable: 154 m of 15 cm cross-fluted cellulose, 2.4 m high,
// through which all the air enters. A perforated pipe along the top wets it, the surplus runs to
// a gutter along the foot and back to the sump behind the wall, where a pump for each compartment
// lifts it again. In this dry air each wet pad takes the intake down near the wet-bulb temperature.
// Outside: a hood against the sun and an insect net. The pads darken from the top down as water
// reaches them, and dry again from the edges when the fans stop.

const { x0, x1, z0, y: Y } = house;
const THICK = 0.15;

/** The cross-fluted cellulose: diagonal flutes crossing each other. */
function padTexture() {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#c9ad7a";
  g.fillRect(0, 0, S, S);
  g.strokeStyle = "#8c7044";
  g.lineWidth = 2.4;
  for (let k = -S; k < S * 2; k += 13) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + S, S);
    g.moveTo(k + S, 0);
    g.lineTo(k, S);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function padMaterial() {
  const map = padTexture();
  map.repeat.set(4, 4);
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = { value: gh.padWet };
    sh.uniforms.uSplit = { value: partitionX };
    sh.uniforms.uY = { value: new THREE.Vector2(Y + pad.y0, Y + pad.y1) };
    sh.uniforms.uT = ghTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPadP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPadP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWet[2];\nuniform float uSplit;\nuniform vec2 uY;\nuniform float uT;\nvarying vec3 vPadP;\nfloat ghN(float x){return fract(sin(x*12.9898)*43758.5453);}")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float wet0 = uWet[vPadP.x < uSplit ? 0 : 1];
        float h = (uY.y - vPadP.y) / (uY.y - uY.x);
        float col = floor(vPadP.x * 4.0);
        float front = wet0 * (1.25 + 0.2 * ghN(col));
        float ghWetAmount = smoothstep(front, front - 0.15, h);
        // trickles moving down the wet face
        float trickle = step(0.8, ghN(col * 1.7)) * smoothstep(0.75, 1.0, sin(h * 26.0 - uT * 3.0 + ghN(col) * 20.0));
        diffuseColor.rgb *= mix(1.0, 0.58 + 0.16 * trickle, ghWetAmount);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, ghWetAmount);");
  };
  m.customProgramCacheKey = () => "gh-pad";
  return m;
}

export function buildPadWall({ p, flat }: Builders) {
  const yt = Y + pad.y1, yb = Y + pad.y0, zi = z0 + THICK / 2;
  // the frame: distribution pipe and its cap along the top, the return gutter along the foot, posts between the panels
  p.add("white", tube(V(x0, yt + 0.09, z0), V(x1, yt + 0.09, z0), 0.055, 8));
  p.add("galv", box3(x0, x1, yt + 0.02, yt + 0.05, z0 - 0.14, z0 + 0.14), box3(x0, x1, yt + 0.05, yt + 0.2, z0 + 0.13, z0 + 0.15), box3(x0, x1, yt + 0.05, yt + 0.2, z0 - 0.15, z0 - 0.13));
  p.add("galv", box3(x0, x1, yb - 0.12, yb - 0.1, z0 - 0.15, z0 + 0.15), box3(x0, x1, yb - 0.12, yb + 0.02, z0 + 0.14, z0 + 0.16), box3(x0, x1, yb - 0.12, yb + 0.02, z0 - 0.16, z0 - 0.14));
  for (let x = x0; x <= x1 + 0.01; x += 2) p.add("galvDark", box3(x - 0.02, x + 0.02, yb - 0.1, yt + 0.02, zi - 0.03, zi + 0.02));
  // outside: the hood and the insect net's frame
  const hz = z0 - 0.75;
  p.add("galv", new THREE.BoxGeometry(x1 - x0, 0.03, 0.9).rotateX(0.22).translate((x0 + x1) / 2, Y + 3.25, z0 - 0.36));
  p.add("galvDark", box3(x0, x1, Y + 0.05, Y + 0.12, hz - 0.03, hz + 0.03));
  for (let x = x0; x <= x1 + 0.01; x += 4) p.add("galvDark", box3(x - 0.03, x + 0.03, Y, Y + 3.1, hz - 0.03, hz + 0.03));

  // the sump behind the wall, its pumps, and their risers back through the gable to each compartment's header
  const { x0: sa, x1: sb, z0: sc, z1: sd, h } = sump;
  const t = 0.15;
  p.add("concrete", slabM(sa, sb, -0.3, Y + h, sd - t, sd), slabM(sa, sb, -0.3, Y + h, sc, sc + t), slabM(sa, sa + t, -0.3, Y + h, sc, sd), slabM(sb - t, sb, -0.3, Y + h, sc, sd));
  flat.add("concrete", slabM(sa - 3, sb + 3, -0.3, Y + 0.04, sc - 2.5, sd + 0.2));
  for (const [i, dx] of [[0, -3.5], [1, 3.5]] as const) {
    const px = partitionX + dx, pz = sc - 1.2;
    p.add("concrete", slabM(px - 0.7, px + 0.7, Y, Y + 0.2, pz - 0.5, pz + 0.5));
    p.add("blue", tube(V(px - 0.55, Y + 0.5, pz), V(px + 0.05, Y + 0.5, pz), 0.17, 12)); // motor
    p.add("blue", new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16).rotateZ(Math.PI / 2).translate(px + 0.15, Y + 0.5, pz)); // volute
    p.add("galvDark", box3(px - 0.6, px + 0.3, Y + 0.2, Y + 0.28, pz - 0.2, pz + 0.2));
    p.add("white", tube(V(px + 0.15, Y + 0.5, pz), V(px + 0.15, Y + 0.5, sc + 1), 0.05, 8)); // suction into the sump
    p.add("white", tube(V(px + 0.15, Y + 0.7, pz), V(px + 0.15, yt + 0.09, pz), 0.05, 8));
    p.add("white", tube(V(px + 0.15, yt + 0.09, pz), V(px + 0.15, yt + 0.09, z0), 0.05, 8));
    p.add("red", new THREE.TorusGeometry(0.07, 0.012, 6, 12).translate(px + 0.15, Y + 1.5 + i * 0.01, pz + 0.12));
  }
  // the return gutter's outlet, dropping to the sump
  p.add("galv", tube(V(partitionX + 0.6, yb - 0.1, z0 - 0.1), V(partitionX + 0.6, Y + 0.95, sd - 0.3), 0.07, 10));
}

export function PadWall() {
  const padMat = useMemo(padMaterial, []);
  const padGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(x1 - x0, pad.y1 - pad.y0, THICK);
    g.translate((x0 + x1) / 2, Y + (pad.y0 + pad.y1) / 2, z0);
    // metre-scaled UVs for the face
    const P = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i), P.getY(i));
    return g;
  }, []);
  const mats = useMemo(() => {
    const normals = rippleNormals();
    normals.repeat.set(2, 2);
    return {
      water: new THREE.MeshPhysicalMaterial({ color: "#2f403f", roughness: 0.2, clearcoat: 0.6, normalMap: normals, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 0.45 }),
      fall: new THREE.MeshBasicMaterial({ color: "#dfeaea", transparent: true, opacity: 0.5, depthWrite: false }),
      net: new THREE.MeshStandardMaterial({ color: "#3c4144", transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 }),
    };
  }, []);
  useFrame((_, dt) => {
    const n = mats.water.normalMap!;
    n.offset.x += dt * 0.03;
    n.offset.y += dt * 0.018;
  });
  const { x0: sa, x1: sb, z0: sc, z1: sd, h } = sump;
  const rect = { x0: sa - 40, x1: sb + 40, z0: sc - 10, z1: z0 + 10 };
  return (
    <group name="gh-pad">
      <mesh geometry={padGeo} material={padMat} receiveShadow />
      <Near rect={rect} r={130}>
        {/* the insect net, from outside */}
        <mesh position={[(x0 + x1) / 2, Y + 1.6, z0 - 0.75]} material={mats.net} renderOrder={2}>
          <planeGeometry args={[x1 - x0, 3.1]} />
        </mesh>
        <mesh position={[(sa + sb) / 2, Y + h - 0.35, (sc + sd) / 2]} rotation-x={-Math.PI / 2} material={mats.water}>
          <planeGeometry args={[sb - sa - 0.3, sd - sc - 0.3]} />
        </mesh>
        {/* the gutter's water falling into the sump */}
        <mesh position={[partitionX + 0.6, Y + h - 0.05, sd - 0.3]} material={mats.fall}>
          <cylinderGeometry args={[0.05, 0.07, 0.65, 8, 1, true]} />
        </mesh>
      </Near>
    </group>
  );
}
