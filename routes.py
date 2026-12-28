"""Six hand-picked walks for the portfolio, or the original full games."""

import json
from pathlib import Path

import numpy as np

# (episode, first vertex, last vertex). Vertex zero is the spawn point.
# The 320-game run in portfolio/ is distinct from the one in recorded/.
PICKS = (
    (34, 462, 503),
    (46, 209, 242),
    (81, 83, 112),
    (107, 386, 430),
    (113, 76, 110),
    (182, 294, 338),
)
ORIGINAL = (10, 80, 120, 160, 240, 320)


def routes(folder=None):
    """Yield episode, start index, full trace and the part to draw.

    Passing a directory preserves the original full-game command line.
    A different training run need not make the same turns at the same times.
    """
    source = Path(folder) if folder else Path("portfolio")
    windows = [(e, 0, None) for e in ORIGINAL] if folder else PICKS
    for episode, first, last in windows:
        path = source / f"42_{episode}.json"
        game = np.array(json.loads(path.read_text()))
        assert (game[0] == 0).all() and (np.abs(game[:, :2]) <= 11).all()
        assert np.all(np.abs(np.diff(game[:, :2], axis=0)).sum(axis=1) == 1)
        assert game[-1, 2] == -100 or len(game) == 10001
        if last is None:
            path_points = game
        else:
            # Both feet on the same grid line, with no cuts or added segments.
            path_points = game[first : last + 1]
            assert len(path_points) == last - first + 1
            x, y = path_points[:, :2].T
            assert x[0] != x[-1] and y[0] == y[-1] and min(y[1:-1]) > y[0]
            assert len(set(zip(x, y))) == len(y)
        yield episode, first, game, path_points
