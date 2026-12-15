import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tint, tube, V } from "../kit/geo";
import { vcyl } from "../kit/build";
import { oval } from "./Site";
export function hen() {
  const cream = "#fff2d6",
    red = "#be3826",
    gold = "#e8952d";
  return {
    body: mergeGeometries([
      tint(oval(0, 0.18, 0, 0.196, 0.136, 0.123, 8), cream),
      tint(oval(-0.15, 0.27, 0, 0.11, 0.062, 0.08, 7), "#ead8ba"),
      ...[-1, 1].flatMap((s) => [
        tint(oval(-0.025, 0.178, s * 0.086, 0.139, 0.09, 0.05, 7), "#f4e3bf"),
        tint(vcyl(0, s * 0.05, 0, 0.13, 0.013, 5), gold),
      ]),
    ]),
    wing: mergeGeometries([
      tint(oval(-0.02, 0, 0.12, 0.15, 0.038, 0.165, 8), cream),
      ...Array.from({ length: 5 }, (_, i) => tint(oval(-0.135 + i * 0.055, 0, 0.265 - i * 0.012, 0.048, 0.02, 0.135, 7), "#e7daba")),
    ]),
    head: mergeGeometries([
      tint(oval(0.038, 0.07, 0, 0.065, 0.11, 0.063, 8), cream),
      tint(oval(0.086, 0.15, 0, 0.068, 0.064, 0.056, 8), cream),
      tint(oval(0.08, 0.214, 0, 0.047, 0.026, 0.019, 7), red),
      tint(oval(0.13, 0.095, 0, 0.02, 0.037, 0.017, 6), red),
      tint(tube(V(0.13, 0.15, 0), V(0.19, 0.136, 0), 0.029, 6, 0.003), gold),
      ...[-1, 1].map((s) => tint(oval(0.11, 0.171, 0.05 * s, 0.009, 0.009, 0.009, 5), "#29180d")),
    ]),
  };
}
