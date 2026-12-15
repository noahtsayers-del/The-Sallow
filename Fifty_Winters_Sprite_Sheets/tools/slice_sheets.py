#!/usr/bin/env python3
"""Cut the sprite sheets back into individual PNGs using the manifests.
Usage:  python slice_sheets.py [sheets_dir] [manifests_dir] [out_dir]
Defaults assume you run it from the tools/ folder. Edit the big sheets, then re-run this
to get every sprite as its own file (organised by sheet and group).  Requires: pip install pillow
"""
import json, os, re, sys
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
sheets = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "..", "sheets")
mans   = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "..", "manifests")
out    = sys.argv[3] if len(sys.argv) > 3 else os.path.join(here, "..", "singles")
slug = lambda s: re.sub(r"[^A-Za-z0-9_.-]+", "_", s).strip("_")[:60] or "x"
n = 0
for mf in sorted(os.listdir(mans)):
    if not mf.endswith(".json"): continue
    m = json.load(open(os.path.join(mans, mf)))
    im = Image.open(os.path.join(sheets, m["sheet"] + ".png")).convert("RGBA")
    for s in m["sprites"]:
        d = os.path.join(out, m["sheet"], slug(s["group"]))
        os.makedirs(d, exist_ok=True)
        im.crop((s["x"], s["y"], s["x"] + s["w"], s["y"] + s["h"])).save(os.path.join(d, slug(s["name"]) + ".png"))
        n += 1
print("wrote", n, "sprites to", os.path.abspath(out))
