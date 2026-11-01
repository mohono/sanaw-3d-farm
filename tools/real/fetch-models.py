#!/usr/bin/env python3
"""Download Poly Haven (CC0) models at 1k as glTF with their bin and textures.
usage: fetch-models.py <dir> <name>...   Each lands in <dir>/<name>/ ."""
import json, os, sys, urllib.parse, urllib.request

def get(url, path=None):
    req = urllib.request.Request(url, headers={"User-Agent": "sanaw-virtual-farm-assets"})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = r.read()
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
    return data

root = sys.argv[1]
for name in sys.argv[2:]:
    d = os.path.join(root, name)
    if os.path.exists(os.path.join(d, name + ".gltf")):
        print(name, "have", flush=True)
        continue
    files = json.loads(get(f"https://api.polyhaven.com/files/{name}"))
    res = files["gltf"].get("1k") or next(iter(files["gltf"].values()))
    g = res["gltf"]
    get(g["url"], os.path.join(d, name + ".gltf"))
    for rel, info in g.get("include", {}).items():
        get(info["url"], os.path.join(d, rel))
    print(name, "ok", flush=True)
