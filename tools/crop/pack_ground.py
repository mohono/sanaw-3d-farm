#!/usr/bin/env python3
"""Readies the low-plant atlas and the stubble tile for the page. The atlas's two rows of renders become one
strip of 8 cells: public/real/crop/ground/cards.webp. Grass is brought to the drawn clumps' mean colour, so the land
keeps its tone. The tile goes out as colour.jpg, with its mean in src/real/stubble.json.
    pack_ground.py <render dir>      (from the project root)"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

src = Path(sys.argv[1])
dst = Path("public/real/crop/ground")
dst.mkdir(parents=True, exist_ok=True)
CELL_W, CELL_H = 512, 448


def load(name, target):
    im = Image.open(src / f"{name}.png").convert("RGBA").resize((CELL_W * 4, CELL_H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float64) / 255
    lin = a[..., :3] ** 2.2
    al = a[..., 3]
    gain = (np.array(target) / 255) ** 2.2 / lin[al > 0.5].mean(0)
    lin = np.clip(lin * gain, 0, 1)
    fill = lin[al > 0.5].mean(0)
    lin = lin * (al[..., None] > 0.02) + fill * (al[..., None] <= 0.02)
    print(name, "gain", gain.round(3), "coverage", round(float(al.mean()), 3))
    return np.dstack([lin ** (1 / 2.2), al])


g = load("grass", (138, 146, 88))
s = load("stubs", (205, 185, 140))
out = np.concatenate([g, s], axis=1)
# lossless WebP: the same pixels as a PNG, a fifth smaller to download
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(dst / "cards.webp", lossless=True, quality=100, method=6, exact=True)
t = Image.open(src / "stubble.png").convert("RGB")
lin = (np.asarray(t, dtype=np.float64) / 255) ** 2.2
# Blotches larger than a stub row would show as a grid when the tile repeats across a field, so they are taken out: each
# pixel is divided by a soft blur of the tile round it (wrapped, as the tile repeats). The field's shader supplies large-scale variation.
SIGMA_M = 0.14
h, w = lin.shape[:2]
px_per_m = w / (12.2 / 72 * 24)
fy = np.fft.fftfreq(h)[:, None]
fx = np.fft.rfftfreq(w)[None, :]
# one tile of ground is w pixels across and h pixels along, so a metre is px_per_m across and px_per_m * h / w along
sx, sy = SIGMA_M * px_per_m, SIGMA_M * px_per_m * h / w
kernel = np.exp(-2 * np.pi**2 * ((fx * sx) ** 2 + (fy * sy) ** 2))
low = np.dstack([np.fft.irfft2(np.fft.rfft2(lin[..., k]) * kernel, s=(h, w)) for k in range(3)])
lin = np.clip(lin / np.maximum(low, 1e-3) * lin.reshape(-1, 3).mean(0), 0, 1)
Image.fromarray((lin ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(dst / "stubble.jpg", quality=93, subsampling=0)
json.dump({"mean": [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], "tile": 12.2 / 72 * 24}, open("src/real/stubble.json", "w"), indent=1)
print(open("src/real/stubble.json").read(), out.shape)
