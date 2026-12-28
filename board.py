"""Plot unscaled paths on the original board and as a row of elevations."""

import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from routes import routes

INK = "#162439"
BLUE = "#1446ce"
APPLE = "#e54428"


def draw_walk(ax, x, y, reward, width, size):
    ax.plot(x, y, color=BLUE, lw=width, solid_joinstyle="miter", solid_capstyle="butt")
    # The first point is an anchor. Count only apples reached during the walk.
    ate = reward[1:] == 10
    ax.scatter(x[1:][ate], y[1:][ate], s=size, c=APPLE, edgecolors="white",
               linewidths=0.65, zorder=3)


def elevations(entries):
    # Keep one square grid for all six outlines. Translate only.
    fig = plt.figure(figsize=(15, 4.6), facecolor="#faf9f5")
    ax = fig.add_axes([0, 0, 1, 1], aspect="equal", xlim=(0, 96), ylim=(-6, 23.44))
    ax.axis("off")
    for i in range(2, 95):
        ax.plot([i, i], [0, 21], lw=0.38, c="#e6e5df", zorder=0)
    for i in range(1, 22):
        ax.plot([2, 94], [i, i], lw=0.38, c="#e6e5df", zorder=0)
    ax.plot([2, 94], [0, 0], color=INK, lw=1)
    for i, (episode, first, _, trace) in enumerate(entries):
        x, y, reward = trace.T
        mid = 10.5 + i * 15
        draw_walk(ax, mid + x - (x.min() + x.max()) / 2, y - y[0], reward, 2.2, 42)
        ax.text(mid, -1.9, f"EP. {episode:03d}", color=INK, family="DejaVu Sans Mono",
                weight="bold", fontsize=14, ha="center", va="center")
        ax.text(mid, -3.9, f"t {first}–{first + len(trace) - 1}", color="#52606d",
                fontsize=11, ha="center", va="center")
    fig.savefig("portfolio.png", dpi=160)
    plt.close(fig)


def boards(entries, folder):
    fig, axes = plt.subplots(2, 3, figsize=(12, 8.7), layout="constrained")
    for ax, (episode, first, game, trace) in zip(axes.flat, entries):
        ax.set(aspect="equal", xlim=(-11.6, 11.6), ylim=(-11.6, 11.6))
        ax.add_patch(plt.Rectangle((-10.5, -10.5), 21, 21, ec="#adb6c6", fc="#fafbfd", lw=0.9))
        x, y, reward = trace.T
        steps = len(trace) - 1
        if folder:
            ax.plot(x, y, color="#223be2", lw=1.15)
            ax.scatter(x[reward == 10], y[reward == 10], s=13, color="#009354", zorder=3)
            ax.scatter(0, 0, s=30, ec="#111", fc="white", zorder=4)
            ax.scatter(x[-1], y[-1], marker="x", color="#ca4022", s=30, zorder=5)
            label = f"{steps} steps   /   {sum(reward == 10)} apples"
        else:
            ax.plot(*game[:, :2].T, color="#c2cbd6", lw=0.9)
            draw_walk(ax, x, y, reward, 2.15, 36)
            label = f"t {first}–{first + steps}   /   {steps} steps"
        ax.axis("off")
        ax.set_title(f"Episode {episode}   /   {label}", fontsize=12, color=INK)
    fig.savefig("board-new.png" if folder else "board.png", dpi=180)
    plt.close(fig)


if __name__ == "__main__":
    source = sys.argv[1] if len(sys.argv) > 1 else None
    walks = list(routes(source))
    if not source:
        elevations(walks)
    boards(walks, source)
