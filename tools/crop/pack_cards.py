#!/usr/bin/env python3
"""Readies the card atlas: colours brought to the tone of the cards they replace (so the crop's edge keeps its
colour), and the fully transparent pixels filled with that same colour, so the shrunken copies the GPU uses
from afar get no dark fringe.    pack_cards.py <cards.png> <out.webp>"""
import sys

import numpy as np
from PIL import Image

im = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float64) / 255
rgb, a = im[..., :3], im[..., 3]
lin = rgb**2.2
# the mean colour of the ears and upper stems, in linear light: the drawn cards' tone, a little less saturated
target = (np.array([190, 160, 106]) / 255) ** 2.2
H = im.shape[0]
top = np.zeros_like(a, bool)
top[: H // 2] = True  # the upper half: ears and upper stems, what shows above the sheet
solid = (a > 0.5) & top
gain = target / lin[solid].mean(0)
print("gain", gain.round(3), "coverage upper", round(float(a[: H // 2].mean()), 3), "lower", round(float(a[H // 2 :].mean()), 3))
lin = np.clip(lin * gain, 0, 1)
fill = lin[a > 0.5].mean(0)
lin = lin * (a[..., None] > 0.02) + fill * (a[..., None] <= 0.02)
out = np.dstack([lin ** (1 / 2.2), a])
# give it a .webp name for lossless WebP: the same pixels as a PNG, a quarter smaller to download
out_img = Image.fromarray((out * 255 + 0.5).astype(np.uint8))
if sys.argv[2].endswith(".webp"):
    out_img.save(sys.argv[2], lossless=True, quality=100, method=6, exact=True)
else:
    out_img.save(sys.argv[2], optimize=True)
