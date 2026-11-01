import * as THREE from "three";

// Contact darkening baked into the models (attribute aOcc: 0 open, 1 fully enclosed). It takes away
// ambient light and sky reflections, not the sun, whose own shadow maps handle direct light.
// Geometry without the attribute reads 0, so the same material serves code-built parts unchanged.

export function withOcclusion<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey.call(m);
  m.customProgramCacheKey = () => key + "|occ";
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aOcc;\nvarying float vOcc;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOcc = aOcc;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vOcc;")
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.0 - vOcc;\nreflectedLight.indirectSpecular *= 1.0 - vOcc * 0.85;");
  };
  return m;
}
