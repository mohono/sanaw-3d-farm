// Runs in the dev server's page (tools/trees/export.html), driven by export.mjs. It generates each
// variant exactly as the farm used to at load time and returns it as a GLB: geometry only, with the
// material settings in the scene's extras. The page rebuilds the materials itself (treeFiles.ts).
import * as THREE from "three";
import { Tree } from "@dgreenheck/ez-tree";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { DEFAULT_LEAF_TINT, specs, treeSlug, type Spec } from "../../src/land/treeSpecs";

type Scale = { x: number; y: number };

function generate(spec: Spec) {
  const tree = new Tree();
  tree.loadPreset(spec.preset);
  tree.options.seed = spec.seed;
  tree.options.leaves.count = Math.max(4, Math.round(tree.options.leaves.count * spec.leafCount));
  tree.options.leaves.size *= spec.leafSize;
  tree.options.leaves.tint = spec.tint ?? DEFAULT_LEAF_TINT;
  // seen from hundreds of metres: far fewer bark polygons, the leaves hide the rest
  const b = tree.options.branch as unknown as { sections: Record<number, number>; segments: Record<number, number> };
  for (const k of Object.keys(b.sections)) b.sections[+k] = Math.max(3, Math.ceil(b.sections[+k] * 0.45));
  for (const k of Object.keys(b.segments)) b.segments[+k] = Math.max(3, Math.ceil(b.segments[+k] * 0.5));
  tree.generate();
  return tree;
}

async function exportAll() {
  const trees = specs.map((s) => ({ spec: s, tree: generate(s) }));
  // ez-tree shares one texture per bark type between all its trees and sets the tiling on it each
  // time a tree is generated, so on the farm the last tree of each bark type set it for all of them.
  // Keep exactly that tiling.
  const tiling = new Map<string, Scale>();
  for (const { tree } of trees) tiling.set(tree.options.bark.type, { ...(tree.options.bark.textureScale as Scale) });

  const exporter = new GLTFExporter();
  const out: Record<string, string> = {};
  for (const { spec, tree } of trees) {
    const box = new THREE.Box3().setFromObject(tree);
    const o = tree.options;
    const group = new THREE.Group();
    const plain = new THREE.MeshBasicMaterial();
    for (const [name, mesh] of [["bark", tree.branchesMesh], ["leaves", tree.leavesMesh]] as const) {
      const m = new THREE.Mesh(mesh.geometry, plain);
      m.name = name;
      group.add(m);
    }
    group.userData = {
      height: box.max.y - box.min.y,
      bark: { type: o.bark.type, tint: o.bark.tint, flatShading: o.bark.flatShading, textured: o.bark.textured, tiling: tiling.get(o.bark.type) },
      leaves: { type: o.leaves.type, tint: o.leaves.tint, alphaTest: o.leaves.alphaTest },
    };
    const glb = (await exporter.parseAsync(group, { binary: true })) as ArrayBuffer;
    const bytes = new Uint8Array(glb);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    out[treeSlug(spec)] = btoa(s);
  }
  return out;
}

(window as unknown as { __exportTrees: typeof exportAll }).__exportTrees = exportAll;

/** How long the page used to spend making the trees, for comparing with reading the files. */
(window as unknown as { __timeGenerate: () => number }).__timeGenerate = () => {
  const t0 = performance.now();
  for (const s of specs) generate(s);
  return performance.now() - t0;
};
