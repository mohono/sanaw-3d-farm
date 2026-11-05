// The tree variants of the wider world. They were generated in the browser with ez-tree on every
// load; now tools/trees/export.mjs generates them once into public/real/trees/, and the page only
// reads the files (src/land/treeFiles.ts). Change a spec here, then re-run the export.

export type Spec = { preset: string; seed: number; leafCount: number; leafSize: number; /** leaf colour multiplier */ tint?: number };

/** late-summer foliage, a touch darker and warmer than spring green */
export const DEFAULT_LEAF_TINT = 0xb8c48a;

export const specs: Spec[] = [
  { preset: "Oak Large", seed: 11, leafCount: 0.4, leafSize: 2.6 },
  { preset: "Ash Large", seed: 23, leafCount: 0.45, leafSize: 2.4 },
  { preset: "Oak Medium", seed: 37, leafCount: 0.5, leafSize: 2.4 },
  { preset: "Ash Medium", seed: 51, leafCount: 0.45, leafSize: 2.4 },
  // the aspen preset is in autumn colour; a green tint brings it back to late summer
  { preset: "Aspen Large", seed: 61, leafCount: 0.5, leafSize: 2.2, tint: 0x6f9a52 },
  { preset: "Pine Large", seed: 73, leafCount: 0.7, leafSize: 1.5 },
];

/** The file name of a variant, e.g. "oak-large-11". */
export const treeSlug = (s: Spec) => `${s.preset.toLowerCase().replace(/\s+/g, "-")}-${s.seed}`;
