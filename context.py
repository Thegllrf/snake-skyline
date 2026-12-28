"""Show the first 13 moves of episode 16, as a context-mode style drawing."""

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
import numpy as np, json, sys
from pathlib import Path

folder = Path(sys.argv[1] if len(sys.argv) > 1 else "recorded")
p = np.array(json.load(open(folder / "42_16.json")))[:14, :2]
fig, ax = plt.subplots(figsize=(6.4, 3.5))
fig.subplots_adjust(0, 0, 1, 1)
ax.set(xlim=(0, 320), ylim=(175, 0))
ax.axis("off")
ax.add_patch(Rectangle((0, 0), 320, 175, fc="#efefef", ec="#444", lw=1))
ax.add_patch(Rectangle((50, 30), 214, 121, fc="none", ec="#d7d7d7", lw=0.8))
ax.text(
    5, 10, "Snake     /     Episode 16     /     13 steps", fontsize=8, color="#333"
)
ax.plot(
    50 - p[:, 1] * 7.35,
    151 + p[:, 0] * 10.9,
    color="#222",
    lw=1.5,
    solid_joinstyle="miter",
)
fig.savefig("context.png" if len(sys.argv) == 1 else "context-new.png", dpi=200)
