"""Refine code-built machines: weld, bevel the hard edges, smooth the rest, bake contact darkening, export one GLB each.

usage: blender -b -P refine.py -- <parts dir> <out dir> [names...]
"""
import json, os, sys, time

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import lib

# leaves that are not rigid parts in the machine's own frame stay exactly as the code builds them
SKIP = ("fill.", "soil", "lug", "belt")
# parts drawn as a big steel lattice or thin bars need no rounding: it would only add triangles
NO_BEVEL = ("rubber", "tyre", "glass", "amber")

args = lib.argv_after_dashes()
src, out = args[0], args[1]
names = args[2:] or [f[:-5] for f in sorted(os.listdir(src)) if f.endswith(".json")]

for name in names:
    t0 = time.time()
    lib.reset()
    leaves = json.load(open(os.path.join(src, name + ".json")))
    main, solo = [], []
    for leaf in leaves:
        p = leaf["path"]
        if any(p.startswith(s) or ("." + s) in p for s in SKIP):
            continue
        ob = lib.from_tris(p.replace(".", "__"), leaf["position"], leaf["uv"])
        if not len(ob.data.polygons):
            continue
        if not any(k in p for k in NO_BEVEL):
            lib.bevel(ob, width=0.01, segments=1, angle=30)
        else:
            lib.sharpen(ob, 42)
        # the machine's own fixed pieces shade each other; wheels, reels and arms live in their own frames
        (main if p.startswith(("parts.", "unit.", "trailer.", "front.", "rear.", "fixed.", "turning.")) or "." not in p else solo).append(ob)
    # a leaf-only model (chassis, paint, ...) is one rigid thing; a model of parts.* and wheel.* is the body plus loose gear
    lib.bake_occlusion(main, rays=16, reach=1.4)
    for ob in solo:
        lib.bake_occlusion([ob], ground=False, rays=12, reach=0.6)
    all_obs = main + solo
    lib.export_glb(os.path.join(out, name + ".glb"), all_obs)
    print(f"[refine] {name}: {lib.tris(all_obs)} tris, {len(all_obs)} leaves, {time.time() - t0:.1f}s", flush=True)
