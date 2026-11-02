#!/usr/bin/env python3
"""Packs the canopy renders for the page: colour.jpg, and nh.png (normal x, normal y, height in r, g, b),
with the numbers the shader needs in src/real/canopy.json.    pack.py <render dir> <public dir>  (from the project root)"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
dst.mkdir(parents=True, exist_ok=True)
col = Image.open(src / "colour.png").convert("RGB")
col.save(dst / "colour.jpg", quality=93, subsampling=0)
n = np.asarray(Image.open(src / "normal.png").convert("RGB"))
h = np.asarray(Image.open(src / "height.png").convert("L"))
Image.fromarray(np.dstack([n[..., 0], n[..., 1], h])).save(dst / "nh.png", optimize=True)
lin = (np.asarray(col, dtype=np.float64) / 255) ** 2.2
hm = h / 255 * 1.25
# the view the tile was rendered from tilts its mean normal toward that camera: the shader takes the tilt out
data = {"mean": [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], "normalMean": [round(float(n[..., k].mean() / 255), 4) for k in (0, 1)], "hmax": 1.25, "tile": 12.2 / 72 * 24, "heightP10": round(float(np.percentile(hm, 10)), 3), "heightP50": round(float(np.percentile(hm, 50)), 3), "heightP90": round(float(np.percentile(hm, 90)), 3), "size": col.size}
json.dump(data, open("src/real/canopy.json", "w"), indent=1)
print(data)
