"""Check the exported browser policy against train.observation and model.Net."""

import base64
from itertools import product
import json
from pathlib import Path
import re
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from train import DIRECTIONS, Net, observation
import numpy as np

NAMES = ["up", "right", "down", "left"]


def read_model():
    source = (ROOT / "docs/architect.js").read_text(encoding="utf-8")
    payload = re.search(r"const encoded = '([^']+)';", source)[1]
    params = np.frombuffer(base64.b64decode(payload, validate=True), "<f4")
    model = Net()
    pos = 0
    for layer in model.p:
        layer[:] = params[pos : pos + layer.size].reshape(layer.shape)
        pos += layer.size
    assert params.size == pos and np.isfinite(params).all()
    return model


def screen(point):
    x, y = point
    return {"x": x + 10, "y": 10 - y}


class ArchitectTest(unittest.TestCase):
    def test_browser_policy(self):
        games, inputs = [], []
        # All attainable target sign pairs, headings and obstacle masks, plus
        # corner cases where the board edge blocks two directions at once.
        for head in [(0, 0), (-10, 10), (10, -10), (10, 10), (-10, -10)]:
            x, y = head
            neighbors = [(x + dx, y + dy) for dx, dy in DIRECTIONS]
            for apple, heading, mask in product(product((-4, 0, 4), repeat=2), range(4), range(16)):
                if apple == head:
                    continue
                # The training code only tests body[3:] for adjacent blocks.
                body = [head, neighbors[(heading + 2) % 4], head]
                body.extend(p for i, p in enumerate(neighbors) if (mask >> i) & 1)
                inputs.append(observation(head, apple, body, heading))
                games.append(dict(snake=list(map(screen, body)), food=screen(apple),
                                  cols=21, rows=21, dir=NAMES[heading]))

        actions = read_model().predict(np.array(inputs)).argmax(axis=1)
        expected = [
            g["dir"] if NAMES[(a + 2) % 4] == g["dir"] else NAMES[a]
            for a, g in zip(actions, games)
        ]
        script = """
            const {turn} = require('./docs/architect.js');
            const games = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
            process.stdout.write(JSON.stringify(games.map(turn)));
        """
        output = subprocess.check_output(["node", "-e", script], cwd=ROOT,
                                         input=json.dumps(games), text=True)
        self.assertEqual(json.loads(output), expected)


if __name__ == "__main__":
    unittest.main()
