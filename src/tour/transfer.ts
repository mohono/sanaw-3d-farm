import { Vector3, type PerspectiveCamera } from "three";
import { hq } from "../estate/layout";
import { groundAt } from "../land/terrain";
import { circuit, slotAt, patchLead, workbench, terminals, type Point } from "../smart/topology";
import { introAt } from "./intro";
import { ethernetAt } from "./network";

const officeX = (hq.office.x0 + hq.office.x1) / 2;
const officeZ = (hq.office.z0 + hq.office.z1) / 2;
const benchY = groundAt(officeX, officeZ) + workbench[1];
const ethernet = patchLead.map<Point>(([x, y, z]) => [
  officeX + workbench[0] + x, benchY + y, officeZ + workbench[2] + z,
]);

// Highlight the probe cable, the cabinet bus and the office patch lead.
// The illustrated frames use the same lens with an object-fit cover crop.
export function drawTransfer(canvas: HTMLCanvasElement, camera: PerspectiveCamera, time: number, still = false) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    k = Math.min(2, devicePixelRatio);
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
  }
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const fit = canvas.closest('[data-cable="true"]') ? Math.min : Math.max;
  const width = still ? fit(w, h * camera.aspect) : w;
  const height = still ? width / camera.aspect : h;
  function project(p: Point) {
    const v = new Vector3(...p).project(camera);
    return { x: (w + v.x * width) / 2, y: (h - v.y * height) / 2 };
  }
  const f = introAt(time);
  let points: Point[], progress: number | undefined;
  let traffic: number[] = [];
  if (f.view === "sensor" && f.transit > 0) {
    const [x, y, z] = terminals[f.channel];
    points = f.flow
      ? [
          [x, y, z],
          [x, y - 1.32, z + 0.2],
        ]
      : [
          [x, y, z],
          [x, y + 0.17, z],
        ];
    progress = Math.min(1, f.transit * 2.5);
  } else if (f.view === "boards" && (f.hop === "endDevice" || f.hop === "accessPoint")) {
    const { cab, slot } = circuit(f.channel);
    const [ed, row] = slotAt(slot),
      [ap] = slotAt(0);
    const y = row + groundAt(cab.x, cab.z);
    const busY = y - 0.089;
    points = [
      [cab.x + ed, y, cab.z + 0.18],
      [cab.x + ed, busY, cab.z + 0.18],
      [cab.x + ap, busY, cab.z + 0.18],
      [cab.x + ap, y, cab.z + 0.18],
    ];
    progress = f.hop === "accessPoint" ? 1 : f.transit;
  } else if (f.view === "ethernet" || f.view === "stream") {
    points = ethernet;
    traffic = ethernetAt(f.network ? f.networkTime : time);
    if (f.view === "ethernet") progress = f.fog ? 1 : f.hop === "hat" ? f.transit : undefined;
  } else return;
  const route = points.map(project);
  const distances = route.slice(1).map((b, i) => Math.hypot(b.x - route[i].x, b.y - route[i].y));
  ctx.beginPath();
  for (const p of route) ctx.lineTo(p.x, p.y);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#092f34b0";
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffcc5e";
  ctx.stroke();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const length = distances.reduce((a, b) => a + b, 0);
  const packet = (fraction: number, featured: boolean) => {
    let left = fraction * length;
    for (const [i, d] of distances.entries()) {
      if (left <= d + 1e-6 && d > 0) {
        const a = route[i],
          b = route[i + 1];
        ctx.beginPath();
        ctx.arc(a.x + ((b.x - a.x) * left) / d, a.y + ((b.y - a.y) * left) / d, featured ? 8 : Math.min(5, Math.max(2.5, length / 24)), 0, 2 * Math.PI);
        ctx.fillStyle = featured ? "#ffb629" : "#62ffd1";
        ctx.fill();
        ctx.strokeStyle = featured ? "white" : "#064c42";
        ctx.stroke();
        break;
      }
      left -= d;
    }
  };
  for (const position of traffic) packet(position, false);
  if (progress !== undefined) packet(progress, true);
}
