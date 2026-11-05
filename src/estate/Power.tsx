import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { box3, Parts, tube, V } from "../kit/geo";
import { siteMaterials, type SiteFinish } from "../kit/site";
import { PoleLines, type PoleLine } from "../land/PowerLine";
import { groundAt } from "../land/terrain";
import { refreshShadows } from "../perf";
import { hq, power } from "./layout";

// The estate's one power network, on the same wooden poles everywhere: the utility's line up the
// access lane to the metering pole at the main gate, the estate's main line up the main road and
// along the grain yard, and a tap to each place that uses power, each ending at its transformer,
// with a service cable from there down to what it feeds. The orchard's well, on the way, gets
// its supply here (its starter panel stands at the wellhead, orchard/layout).

const ORCHARD_PANEL = { x: -109.45, z: -48.5 };

function cables() {
  const p = new Parts<SiteFinish>();
  const drop = (from: [number, number], to: THREE.Vector3) => p.add("dark", tube(V(from[0], groundAt(from[0], from[1]) + 6.4, from[1]), to, 0.025, 6));
  // the HQ office, at its north-west corner, into a meter box on the gable
  const o = hq.office, oy = groundAt(o.x0, o.z0) + 0.14;
  p.add("galvDark", box3(o.x0 - 0.12, o.x0, oy + 1.2, oy + 2, o.z0 + 0.5, o.z0 + 1.1));
  drop(power.taps[0][power.taps[0].length - 1], V(o.x0 - 0.06, oy + 3.6, o.z0 + 0.8));
  p.add("dark", tube(V(o.x0 - 0.06, oy + 3.6, o.z0 + 0.8), V(o.x0 - 0.06, oy + 2, o.z0 + 0.8), 0.025, 6));
  // the orchard's well
  const orchardTap = power.taps[power.taps.length - 1];
  const end = orchardTap[orchardTap.length - 1];
  drop(end, V(ORCHARD_PANEL.x, groundAt(ORCHARD_PANEL.x, ORCHARD_PANEL.z) + 1.5, ORCHARD_PANEL.z));
  return p.build();
}

export function Power() {
  const lines = useMemo<PoleLine[]>(
    () => [
      { line: power.feed, transformers: [power.feed[power.feed.length - 1]] },
      { line: power.main, transformers: [power.yardTx], skipFirst: true },
      ...power.taps.map((line) => ({ line, transformers: [line[line.length - 1]], skipFirst: true })),
    ],
    [],
  );
  const drops = useMemo(cables, []);
  const sm = siteMaterials();
  useEffect(() => refreshShadows(), []);
  return (
    <group name="estate-power">
      <PoleLines lines={lines} />
      {[...drops].map(([k, g]) => (
        <mesh key={k} geometry={g} material={sm[k]} />
      ))}
    </group>
  );
}
