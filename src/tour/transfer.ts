import { Vector3, type PerspectiveCamera } from "three";
import { circuit, slotAt, hat, fog, terminals, type Point } from "../smart/topology";
import { source } from "./intro";

// Highlight the cable under the probe, the cabinet bus and the office patch lead.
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
  const width = still ? Math.max(w, h * camera.aspect) : w;
  const height = still ? width / camera.aspect : h;
  function project(p: Point) {
    const v = new Vector3(...p).project(camera);
    return { x: (w + v.x * width) / 2, y: (h - v.y * height) / 2 };
  }
  let points: Point[], progress: number;
  if (time >= 9 && time < 12) {
    const [x, y, z] = terminals[source];
    points = [
      [x, y - 0.025, z],
      [x, y - 0.07, z],
      [x, y - 0.115, z],
    ];
    progress = (time - 9) / 2;
  } else if (time >= 18 && time < 23) {
    const { cab, slot } = circuit(source);
    const [ed, y] = slotAt(slot),
      [ap] = slotAt(0);
    const busY = y - 0.089;
    points = [
      [cab.x + ed, y, cab.z + 0.18],
      [cab.x + ed, busY, cab.z + 0.18],
      [cab.x + ap, busY, cab.z + 0.18],
      [cab.x + ap, y, cab.z + 0.18],
    ];
    // Poll in the first second, then show the EndDevice reply.
    if (time < 19) points.reverse();
    progress = time < 19 ? time - 18 : time - 19;
  } else if (time >= 60.5 && time < 65) {
    points = [hat, [130.3, 1.99, 157.25], [130.48, 1.79, 157.32], [130.87, 1.79, 157.29], fog];
    progress = (time - 60.5) / 1.5;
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
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || progress > 1) return;
  let left = progress * distances.reduce((a, b) => a + b, 0);
  for (const [i, d] of distances.entries()) {
    if (left <= d && d > 0) {
      const a = route[i],
        b = route[i + 1];
      ctx.beginPath();
      ctx.arc(a.x + ((b.x - a.x) * left) / d, a.y + ((b.y - a.y) * left) / d, 6, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffb629";
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.stroke();
      break;
    }
    left -= d;
  }
}
