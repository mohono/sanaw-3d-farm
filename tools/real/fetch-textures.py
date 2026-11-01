#!/usr/bin/env python3
"""Download Poly Haven (CC0) PBR texture sets at 1k: diffuse, GL normal, roughness.
usage: fetch-textures.py <dir> <name>...   Each set lands in <dir>/<name>/ ."""
import json, os, sys, urllib.request

def get(url, path=None):
    req = urllib.request.Request(url, headers={"User-Agent": "sanaw-virtual-farm-assets"})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read()
    if path:
        with open(path, "wb") as f:
            f.write(data)
    return data

root = sys.argv[1]
for name in sys.argv[2:]:
    d = os.path.join(root, name)
    os.makedirs(d, exist_ok=True)
    files = json.loads(get(f"https://api.polyhaven.com/files/{name}"))
    for slot, out in (("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")):
        if slot not in files:
            print(name, "missing", slot)
            continue
        target = os.path.join(d, out + ".jpg")
        if not os.path.exists(target):
            get(files[slot]["1k"]["jpg"]["url"], target)
    print(name, "ok", flush=True)
