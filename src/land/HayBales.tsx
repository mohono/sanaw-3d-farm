import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { distToLine, inPolygon, plots, type Pt } from "./layout";
import { railway } from "./world";
import { groundAt } from "./terrain";
import { tex } from "./textures";
import { rng } from "./Wheat";
import { ground } from "./config";
import { fieldA, passWidth, passX0 } from "../farm/layout";

/** End face of a round bale: the rolled straw spiral, drawn on a canvas. */
function endTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b8975a";
  g.fillRect(0, 0, S, S);
  const r = rng(3);
  for (let k = 0; k < 900; k++) {
    const a = k * 0.16, rad = (k / 900) * S * 0.5;
    g.strokeStyle = `rgba(${120 + r() * 70},${95 + r() * 55},${50 + r() * 30},0.6)`;
    g.lineWidth = 1 + r() * 1.5;
    g.beginPath();
    g.arc(S / 2, S / 2, rad, a, a + 0.5 + r() * 0.6);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Round straw bales left in rows after harvest: scattered over the far-left fields, a few on the near stubble. */
export function HayBales() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const r = rng(41);
    const out: { x: number; z: number; rot: number }[] = [];
    const stubble = plots.filter((p) => p.type === ground.stubble);
    const scatter = (area: Pt[], n: number, x0: number, x1: number, z0: number, z1: number, rowEvery: number) => {
      let tries = 0;
      while (n > 0 && tries++ < n * 60) {
        // bales sit roughly along the baler's passes
        const z = z0 + Math.floor(r() * ((z1 - z0) / rowEvery)) * rowEvery + (r() - 0.5) * 3;
        const x = x0 + r() * (x1 - x0);
        if (!inPolygon(x, z, area) || distToLine(x, z, railway) < 20) continue;
        out.push({ x, z, rot: (r() - 0.5) * 0.5 });
        n--;
      }
    };
    scatter(stubble[1].pts, 110, -1180, -620, -110, 290, 24);
    scatter(stubble[0].pts, 22, -470, -276, -150, -40, 26);
    scatter(stubble[2].pts, 14, 270, 530, 170, 462, 26);
    // the front of Field A, harvested last week: bales where the baler dropped them along each windrow
    // (none on the lanes the combine and the grain cart use across it)
    // (their own random stream, so the bales above stay where they were)
    const rb = rng(43);
    for (let x = passX0 - passWidth / 2; x < fieldA.x1 - 4; x += passWidth)
      for (let z = fieldA.liveZ1 + 72 + rb() * 6; z < fieldA.z1 - 6; z += 22 + rb() * 18)
        if (rb() < 0.7) out.push({ x: x + (rb() - 0.5) * 1.5, z, rot: (rb() - 0.5) * 0.4 });
    return out;
  }, []);

  const material = useMemo(() => {
    const side = tex("withered_grass", "diff").clone();
    side.repeat.set(2, 1);
    side.needsUpdate = true;
    const body = new THREE.MeshStandardMaterial({ map: side, color: "#e3c88a", roughness: 1 });
    const end = new THREE.MeshStandardMaterial({ map: endTexture(), roughness: 1 });
    return [body, end, end];
  }, []);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((s, i) => {
      e.set(0, s.rot, Math.PI / 2);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(s.x, groundAt(s.x, s.z) + 0.72, s.z), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]} material={material} castShadow receiveShadow>
      <cylinderGeometry args={[0.75, 0.75, 1.2, 24, 1, false]} />
    </instancedMesh>
  );
}
