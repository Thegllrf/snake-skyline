import matplotlib

matplotlib.use("Agg")
import sys
import matplotlib.pyplot as plt
from routes import routes
from matplotlib.patches import Rectangle, Polygon


def frame(a, steps, score, window):
    def rect(x, y, w, h, c="black", ec="none", lw=0):
        a.add_patch(Rectangle((x, y), w, h, fc=c, ec=ec, lw=lw))

    rect(0, 0, 320, 175, "#efefef", "#333", 1)
    rect(0, 0, 320, 5, "white")
    a.text(2, 3.1, "Snake", fontsize=3.8, va="center")
    a.text(318, 3.1, "−    □    ×", fontsize=4, ha="right", va="center")
    rect(2, 6, 16, 4, "#dedede", "#bdbdbd", 0.3)
    a.text(10, 8, "Reset", ha="center", va="center", fontsize=3.7)
    rect(50, 29, 212, 0.35, "#bdbdbd")
    a.text(54, 35, f"{steps} steps\n{score} apples{window}", fontsize=7.5, va="top")
    rect(50, 140, 212, 9)
    for x, w, y in [
        (50, 8, 120),
        (61, 11, 108),
        (73, 4, 130),
        (78, 7, 106),
        (86, 8, 99),
        (95, 4, 117),
        (99, 8, 104),
        (108, 9, 96),
        (117, 2, 98),
        (119, 6, 113),
        (125, 7, 105),
        (133, 4, 135),
        (136, 19, 86),
        (156, 4, 144),
        (160, 4, 113),
        (165, 6, 117),
        (173, 12, 106),
        (187, 7, 130),
        (222, 7, 132),
        (228, 16, 118),
        (248, 3, 100),
        (250, 5, 79),
        (255, 1, 135),
    ]:
        rect(x, y, w, 149 - y)
    for x, y, w, h in [(66.5, 86, 11, 23), (145.5, 59, 19, 29)]:
        z = [
            (0, 0),
            (0.07, 0.28),
            (0.1, 0.28),
            (0.1, 0.45),
            (0.19, 0.45),
            (0.19, 0.58),
            (0.30, 0.58),
            (0.30, 0.75),
            (0.4, 0.75),
            (0.4, 0.9),
            (0.5, 0.9),
            (0.5, 1),
        ]
        a.add_patch(
            Polygon(
                [(x + w * i, y + h * j) for i, j in z]
                + [(x - w * i, y + h * j) for i, j in z[::-1]],
                fc="black",
            )
        )
    for x, w, y in [(229, 14, 81), (230, 12, 60), (235, 1.4, 47)]:
        rect(x, y, w, 145 - y)
    rect(197, 43, 25, 104, "none", "#ff2525", 0.82)


folder = sys.argv[1] if len(sys.argv) > 1 else None
target = "snake-new.png" if folder else "snake-320.png"
fig = plt.figure(figsize=(14.9, 13.6))
for i, (e, start, _, t) in enumerate(routes(folder)):
    steps = len(t) - 1
    score = (t[1:, 2] == 10).sum()
    window = "" if folder else f"\nt = {start}–{start + steps}"
    print(e, steps, score)
    a = fig.add_axes(
        [
            (27 + 370 * (i % 2)) / 745,
            1 - (15 + 220 * (i // 2) + 208) / 680,
            320 / 745,
            208 / 680,
        ]
    )
    a.set(xlim=(0, 320), ylim=(208, 0))
    a.axis("off")
    frame(a, steps, score, window)
    if folder:
        x = 209.5 - t[:, 1] * 1.04
        y = 91 + t[:, 0] * 4.26
    else:
        # Centre the selected walk in the lot. All six use the same scale.
        x = 209.5 + 1.9 * (t[:, 0] - (t[:, 0].max() + t[:, 0].min()) / 2)
        y = 140 - 4.7 * (t[:, 1] - t[0, 1])
    assert min(x) > 197 and max(x) < 222 and min(y) > 43 and max(y) <= 140
    a.plot(x, y, color="#1625ff", lw=0.68 if folder else 1, solid_joinstyle="miter")
    a.text(
        160,
        194,
        f"Episode {e}",
        fontsize=27,
        family=["Liberation Serif", "Times New Roman", "DejaVu Serif"],
        ha="center",
        va="center",
    )
fig.savefig(target, dpi=300)
