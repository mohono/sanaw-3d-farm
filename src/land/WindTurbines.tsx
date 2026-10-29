import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groundAt } from "./terrain";
import { turbines } from "./world";

// A small wind farm on the rolling land to the right, far behind the farm: modern three-blade
// turbines (100 m hub, 55 m blades) turning slowly in the haze, all facing into the wind.

const HUB = 100;
const BLADE = 55;


/** The wind blows toward +x/+z (wind.ts), so rotors face the other way. */
const YAW = Math.atan2(0.8, 0.6) + Math.PI;

/** One blade along +y from the hub: rounded root, widest chord near the root, tapering to a thin tip. */
function bladeGeometry() {
  const s = new THREE.Shape();
  const chord = (t: number) => (t < 0.18 ? 1.6 + (t / 0.18) * 2.2 : 3.8 * Math.max(0, 1 - (t - 0.18) / 0.82) ** 1.1 + 0.45);
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (i) s.lineTo(-chord(t) * 0.32, t * BLADE); // leading edge, nearly straight
    else s.moveTo(-chord(t) * 0.32, 0);
  }
  for (let i = n; i >= 0; i--) {
    const t = i / n;
    s.lineTo(chord(t) * 0.68, t * BLADE); // trailing edge carries most of the chord
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }).translate(0, 0, -0.3);
}

function rotorGeometry() {
  const blade = bladeGeometry();
  const parts = [0, 1, 2].map((k) => blade.clone().rotateZ((k * Math.PI * 2) / 3).toNonIndexed());
  const spinner = new THREE.SphereGeometry(2.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 1.6).toNonIndexed();
  return mergeGeometries([...parts.map((p) => p.deleteAttribute("uv")), spinner.deleteAttribute("uv")]);
}

function bodyGeometry() {
  const tower = new THREE.CylinderGeometry(1.4, 2.4, HUB, 28, 1, true).translate(0, HUB / 2, 0);
  const nacelle = new THREE.CapsuleGeometry(1.9, 9, 6, 16).rotateX(Math.PI / 2).translate(0, HUB + 0.6, -2.2);
  const base = new THREE.CylinderGeometry(5, 5.5, 1.2, 24).translate(0, -0.3, 0);
  return mergeGeometries([tower, nacelle, base].map((g) => (g.index ? g.toNonIndexed() : g).deleteAttribute("uv")));
}

export function WindTurbines() {
  const body = useMemo(bodyGeometry, []);
  const rotor = useMemo(rotorGeometry, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e9ebe8", roughness: 0.55 }), []);
  const rotors = useRef<(THREE.Mesh | null)[]>([]);

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    rotors.current.forEach((m, i) => m && (m.rotation.z = turbines[i].phase - t * turbines[i].speed));
  });

  return (
    <group>
      {turbines.map(({ x, z }, i) => (
        <group key={i} position={[x, groundAt(x, z), z]} rotation-y={YAW + (i - 1.5) * 0.04}>
          <mesh geometry={body} material={mat} />
          {/* rotor on the nacelle's upwind face, tilted up a few degrees as real ones are */}
          <group position={[0, HUB + 0.6, 4.6]} rotation-x={-0.08}>
            <mesh ref={(m) => void (rotors.current[i] = m)} geometry={rotor} material={mat} />
          </group>
        </group>
      ))}
    </group>
  );
}
