import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { emitDust } from "./Dust";
import { streams } from "./state";
import { rng } from "../land/Wheat";
import { receiveMovingShadow } from "../kit/movingShadow";

// Grain on the move: the stream from the combine's spout into the cart, from the cart's spout
// into the truck, and out of the trailer's hopper gates into the pit. Each is a column of falling
// kernels (a streaked texture running down an open tube) from the spout to the heap below, with
// a little dust where it lands. The machines say where their spouts are each frame.

/** Kernels falling in strands, with gaps: tiles down the stream. */
function grainStreak() {
  const W = 64, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(12);
  // strands of kernels: dense down the middle of the stream, thinning to its edges
  for (let i = 0; i < 3200; i++) {
    const l = 0.7 + r() * 0.45;
    g.fillStyle = `rgba(${Math.round(226 * l)},${Math.round(182 * l)},${Math.round(104 * l)},1)`;
    const x = W / 2 + (r() + r() + r() - 1.5) * W * 0.5, y = r() * H;
    g.fillRect(((x % W) + W) % W, y, 2 + r() * 1.5, 3 + r() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** An open tube of radius 1 hanging from its top (y 0 down to y −1). */
const tubeGeometry = () => new THREE.CylinderGeometry(1, 0.8, 1, 10, 1, true).translate(0, -0.5, 0);

export function GrainStreams() {
  const geometry = useMemo(tubeGeometry, []);
  const material = useMemo(() => {
    const map = grainStreak();
    return receiveMovingShadow(new THREE.MeshStandardMaterial({ map, alphaMap: map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 }));
  }, []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    // the kernels run down the tube (texture scroll), faster than any machine moves
    material.map!.offset.y += dt * 2.4;
    const set = (k: number, on: boolean, top: THREE.Vector3, bottomY: number, r: number) => {
      const m = refs.current[k];
      if (!m) return;
      m.visible = on && top.y > bottomY + 0.05;
      if (!m.visible) return;
      m.position.copy(top);
      m.scale.set(r, top.y - bottomY, r);
      if (Math.random() < dt * 5) emitDust(top.x, bottomY + 0.1, top.z, (Math.random() - 0.5) * 0.6, 0.35, (Math.random() - 0.5) * 0.6, 2.2, 0.5, 2.2, 0.4);
    };
    set(0, streams.combineFlow, streams.combineSpout, streams.cartHeapTop.y, 0.2);
    set(1, streams.cartFlow, streams.cartSpout, streams.truckHeapTop.y, 0.22);
    set(2, streams.gateFlow, streams.gates[0], streams.gates[0].y - 1.2, 0.18);
    set(3, streams.gateFlow, streams.gates[1], streams.gates[1].y - 1.2, 0.18);
  });

  return (
    <group>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} ref={(m) => void (refs.current[k] = m)} geometry={geometry} material={material} visible={false} frustumCulled={false} />
      ))}
    </group>
  );
}
