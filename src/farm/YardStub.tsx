import { useMemo } from "react";
import * as THREE from "three";
import { yardLane } from "./layout";
import { groundAt } from "../land/terrain";

/** Stand-ins until the grain yard is built: the weighbridge deck and the receiving pit's grate on the truck lane. */
export function YardStub() {
  const mats = useMemo(() => ({ deck: new THREE.MeshStandardMaterial({ color: "#a9a59b", roughness: 0.8 }), grate: new THREE.MeshStandardMaterial({ color: "#2a2b2c", roughness: 0.6, metalness: 0.5 }) }), []);
  const y = (x: number) => groundAt(x, yardLane.z);
  return (
    <group>
      <mesh position={[yardLane.scaleX, y(yardLane.scaleX) + 0.15, yardLane.z]} material={mats.deck} receiveShadow>
        <boxGeometry args={[21.3, 0.3, 3.4]} />
      </mesh>
      <mesh position={[yardLane.pitX, y(yardLane.pitX) + 0.03, yardLane.z]} material={mats.grate} receiveShadow>
        <boxGeometry args={[10, 0.06, 3.6]} />
      </mesh>
    </group>
  );
}
