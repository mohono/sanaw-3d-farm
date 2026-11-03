import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { Rect } from "../kit/scene";
import { groundAt } from "../land/terrain";
import { ESTATE, SECTIONS } from "./lands";
import { story } from "./now";

// The lands drawn on the ground while the Farms & agronomy chapter plays: the estate's boundary and
// its four irrigated sections, in the platform map's own colours, as if its drawing lay on the farm.

/** A rect's outline, following the ground a little above it. */
function outline(r: Rect, lift: number, step = 8) {
  const corners: [number, number][] = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1], [r.x0, r.z0]];
  const out: number[] = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      out.push(x, groundAt(x, z) + lift, z);
    }
  }
  const [x, z] = corners[0];
  out.push(x, groundAt(x, z) + lift, z);
  return out;
}

export function Lands() {
  const size = useThree((s) => s.size);
  const fade = useRef(0);
  const mats = useMemo(
    () => ({
      estate: new LineMaterial({ color: "#f8fafc", linewidth: 2.2, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }),
      section: new LineMaterial({ color: "#22c55e", linewidth: 3, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }),
    }),
    [],
  );
  const lines = useMemo(() => {
    const make = (r: Rect, m: LineMaterial, lift: number) => {
      const l = new Line2(new LineGeometry().setPositions(outline(r, lift)), m);
      l.frustumCulled = false;
      l.renderOrder = 8;
      l.visible = false;
      return l;
    };
    return [make(ESTATE, mats.estate, 0.6), ...SECTIONS.map((s) => make(s.rect, mats.section, 0.9))];
  }, [mats]);

  useEffect(() => {
    for (const m of Object.values(mats)) m.resolution.set(size.width, size.height);
  }, [size, mats]);

  useFrame((_, delta) => {
    const on = story.open && !!story.moment?.lands;
    fade.current = THREE.MathUtils.damp(fade.current, on ? 1 : 0, 2.5, delta);
    mats.estate.opacity = 0.7 * fade.current;
    mats.section.opacity = 0.9 * fade.current;
    for (const l of lines) l.visible = fade.current > 0.01;
  }, -1);

  return (
    <group name="story-lands">
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </group>
  );
}
