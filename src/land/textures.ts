import * as THREE from "three";

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

/** A tiling Poly Haven texture from public/tex: `diff` (colour, sRGB) or `nor_gl` (normal map). */
export function tex(name: string, kind: "diff" | "nor_gl") {
  const key = `${name}_${kind}`;
  let t = cache.get(key);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}tex/${key}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (kind === "diff") t.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, t);
  }
  return t;
}
