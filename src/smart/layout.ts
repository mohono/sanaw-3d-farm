// What the smart layer adds to the estate, and where it stands. Metres; +x right, +z toward the hero camera.

import { maizeRadius, pivot } from "../farm/layout";

/** The communications mast on the HQ pad, between the office and the garden. */
export const mast = { x: 150, z: 245, h: 30, hwFoot: 1.6, hwTop: 0.55, compound: 5 };

/** Where the pivot's arm and end gun never reach: the maize field's station stands just beyond, at this bearing from the pivot (front right, as the hero sees it). */
const bearing = Math.PI / 4;
const edge = (r: number) => [pivot.x + Math.cos(bearing) * r, pivot.z + Math.sin(bearing) * r] as [number, number];

/** The maize's edge: a station with no cable back (off grid), a soil station, and where its probes lie in the wet part of the crop. */
export const maizeEdge = { station: edge(maizeRadius + 5), soil: edge(maizeRadius + 2.5), soilProbes: edge(maizeRadius - 9) };

/** The wheat's margin, between the main road and Field A: clear of the combine's passes (they start at x 117) and of the parked pickup (z −108). */
export const wheatMargin = { station: [102.5, -30] as [number, number], soil: [102.5, -24] as [number, number], soilProbes: [107, -24] as [number, number] };

/** The security cameras, one pole inside each gate. */
export const cctv: { x: number; z: number; looks: number[] }[] = [
  { x: 84.5, z: 314.4, looks: [Math.PI * 0.42, -Math.PI * 0.6] },
  { x: 333.5, z: -210.2, looks: [Math.PI * 0.55, -Math.PI * 0.2] },
];
