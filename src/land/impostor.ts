import * as THREE from "three";

// Impostors: render a detailed object once into a texture atlas — from 8 directions around it
// at 3 heights, lit by the scene's sun and sky — then draw each copy as a single card that faces
// the camera and shows the baked view closest to where the camera actually is. From a few dozen
// metres on, a card is indistinguishable from the mesh at 2 triangles instead of thousands.

export const AZIMUTHS = 8;
export const ELEVATIONS = [8, 35, 70]; // degrees above the horizon

export type Impostor = {
  atlas: THREE.Texture;
  /** the full-detail parts it was baked from (drawn as real 3D close to the camera) */
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** bounding-sphere radius and centre height, in the object's own units */
  radius: number;
  centerY: number;
};

export function bakeImpostor(
  gl: THREE.WebGLRenderer,
  objects: THREE.Object3D[],
  opts: { sun: THREE.Vector3; sunColor: THREE.ColorRepresentation; sunIntensity: number; environment: THREE.Texture | null; tile?: number },
): Impostor {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  objects.forEach((o) => group.add(o));
  scene.add(group);
  scene.environment = opts.environment;
  const sun = new THREE.DirectionalLight(opts.sunColor, opts.sunIntensity);
  sun.position.copy(opts.sun).multiplyScalar(100);
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight("#fff1d6", "#5a4a32", opts.environment ? 0.35 : 1));

  const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
  const r = sphere.radius * 1.02;
  const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, r * 6);
  const tile = opts.tile ?? 256;
  const target = new THREE.WebGLRenderTarget(tile * AZIMUTHS, tile * ELEVATIONS.length, { samples: 4, type: THREE.HalfFloatType });
  target.texture.generateMipmaps = true;
  target.texture.minFilter = THREE.LinearMipmapLinearFilter;

  const prevTarget = gl.getRenderTarget();
  const prevClear = gl.getClearColor(new THREE.Color());
  const prevAlpha = gl.getClearAlpha();
  gl.setClearColor(0x000000, 0);
  target.scissorTest = false;
  gl.setRenderTarget(target);
  gl.clear();
  // one tile per view: the render target's own viewport/scissor select the tile
  target.scissorTest = true;
  ELEVATIONS.forEach((elDeg, ei) => {
    const el = THREE.MathUtils.degToRad(elDeg);
    for (let ai = 0; ai < AZIMUTHS; ai++) {
      const az = (ai / AZIMUTHS) * Math.PI * 2;
      cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(r * 3).add(sphere.center);
      cam.lookAt(sphere.center);
      cam.updateMatrixWorld();
      target.viewport.set(ai * tile, ei * tile, tile, tile);
      target.scissor.set(ai * tile, ei * tile, tile, tile);
      gl.setRenderTarget(target);
      gl.render(scene, cam);
    }
  });
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height);
  gl.setRenderTarget(prevTarget);
  gl.setClearColor(prevClear, prevAlpha);

  const parts = objects.flatMap((o) => {
    const out: Impostor["parts"] = [];
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh) out.push({ geometry: mesh.geometry, material: mesh.material as THREE.Material });
    });
    return out;
  });
  return { atlas: target.texture, parts, radius: r, centerY: sphere.center.y };
}

/**
 * GLSL for the card vertex stage: turn the unit quad to face `eye`, and work out which two
 * baked views (neighbouring azimuths, nearest elevation) to blend for this direction.
 */
export const cardGLSL = /* glsl */ `
attribute float aRot;
varying vec2 vUvA;
varying vec2 vUvB;
varying float vBlend;
vec3 cardPosition(vec3 center, float size, vec3 eye, vec2 corner) {
  vec3 f = normalize(eye - center);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-5, 0.0, 0.0));
  vec3 up = cross(f, right);
  // which baked views: azimuth around the object (in its own rotated frame) and elevation
  float az = atan(f.x, f.z) - aRot;
  float a = mod(az / 6.2831853 * ${AZIMUTHS.toFixed(1)}, ${AZIMUTHS.toFixed(1)});
  float a0 = floor(a);
  vBlend = a - a0;
  float a1 = mod(a0 + 1.0, ${AZIMUTHS.toFixed(1)});
  float el = degrees(asin(clamp(f.y, -1.0, 1.0)));
  float e = el < ${((ELEVATIONS[0] + ELEVATIONS[1]) / 2).toFixed(1)} ? 0.0 : el < ${((ELEVATIONS[1] + ELEVATIONS[2]) / 2).toFixed(1)} ? 1.0 : 2.0;
  vec2 uvTile = corner + 0.5;
  vUvA = vec2((a0 + uvTile.x) / ${AZIMUTHS.toFixed(1)}, (e + uvTile.y) / ${ELEVATIONS.length.toFixed(1)});
  vUvB = vec2((a1 + uvTile.x) / ${AZIMUTHS.toFixed(1)}, (e + uvTile.y) / ${ELEVATIONS.length.toFixed(1)});
  return center + (right * corner.x + up * corner.y) * size;
}`;

/** Resolves once every texture map on these materials has its image decoded (bakes need real pixels). */
export function texturesReady(materials: THREE.Material[]): Promise<void> {
  const maps = materials.flatMap((m) => {
    const mm = m as THREE.MeshStandardMaterial;
    return [mm.map, mm.alphaMap, mm.normalMap].filter(Boolean) as THREE.Texture[];
  });
  const ready = () =>
    maps.every((t) => {
      const img = t.image as HTMLImageElement | undefined;
      return img && (img.complete === undefined || (img.complete && img.naturalWidth > 0));
    });
  return new Promise((resolve) => {
    const start = performance.now();
    const check = () => (ready() || performance.now() - start > 8000 ? resolve() : setTimeout(check, 50));
    check();
  });
}
