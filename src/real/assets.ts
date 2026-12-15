import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { addPack } from "./realize";

// Everything the realistic version loads before the first frame. Machines keep the builders'
// synchronous shape, so the files are read up front and the builders find them ready.

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Plain float attributes in the model's own frame, whatever the file's compression quantized them to. */
function unpack(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute;
    const out = new Float32Array(a.count * a.itemSize);
    // getComponent already undoes a normalized attribute's integer scale
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  mesh.updateWorldMatrix(true, false);
  g.applyMatrix4(mesh.matrixWorld);
  // the file's vertex colour carries how open each point is to the sky; missing (0) must mean "fully open"
  const c = g.getAttribute("color") as THREE.BufferAttribute | undefined;
  if (c) {
    const occ = new Float32Array(c.count);
    for (let i = 0; i < c.count; i++) occ[i] = 1 - c.getX(i);
    g.setAttribute("aOcc", new THREE.BufferAttribute(occ, 1));
    g.deleteAttribute("color");
  }
  return g;
}

async function loadPack(name: string, url: string) {
  const gltf = await loader.loadAsync(url);
  const leaves = new Map<string, THREE.BufferGeometry>();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) leaves.set(o.name, unpack(o as THREE.Mesh));
  });
  addPack(name, leaves, !!gltf.scene.userData?.whole);
}

/** Read the machines' files before the scene mounts. A missing file only means that machine stays code-built. */
export async function preloadReal(onProgress?: (done: number, total: number) => void) {
  await MeshoptDecoder.ready;
  const res = await fetch(import.meta.env.BASE_URL + "real/manifest.json").catch(() => null);
  const names: string[] = res?.ok ? await res.json() : [];
  let done = 0;
  await Promise.all(
    names.map(async (n) => {
      try {
        await loadPack(n, `${import.meta.env.BASE_URL}real/machines/${n}.glb`);
      } catch (e) {
        console.warn("[real] no model for", n, e);
      }
      onProgress?.(++done, names.length);
    }),
  );
  await preloadScenes();
}

// ---- scanned props and walking figures: their whole glTF scenes, read up front like the machines ------------------------------

const scenes = new Map<string, GLTF>();
export const getScene = (name: string) => scenes.get(name);

const PROPS = ["old_tyre", "Barrel_01", "barrel_03", "wooden_crate_01", "plastic_crate_01", "propane_tank", "metal_jerrycan_green", "metal_trash_can", "cement_bag", "compost_bags", "concrete_road_barrier", "wooden_ladder", "trashbag"];
const WALKERS = ["walker_m", "walker_f"];

/** Props and walking figures. Each is optional: a missing file only means there is one object fewer. */
export async function preloadScenes() {
  const read = async (name: string, url: string) => {
    try {
      scenes.set(name, await loader.loadAsync(url));
    } catch (e) {
      console.warn("[real] no scene for", name, e);
    }
  };
  await Promise.all([...PROPS.map((n) => read(n, `${import.meta.env.BASE_URL}real/props/${n}.glb`)), ...WALKERS.map((n) => read(n, `${import.meta.env.BASE_URL}real/people/${n}.glb`))]);
}
