"""Headless implementation of the Hennie de Harder Snake experiment.
https://github.com/henniedeharder/snake
Run python train.py for 320 games. Outputs go into fresh/, never recorded/.
"""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
from pathlib import Path
from collections import deque
import json, random, sys
import numpy as np
from model import Net

DIRECTIONS = ((0, 1), (1, 0), (0, -1), (-1, 0))


def fruit(occupied):
    while True:
        pt = random.randint(-10, 10), random.randint(-10, 10)
        if pt not in occupied:
            return pt


def observation(pos, apple, body, heading):
    x, y = pos
    relative = [(apple[0] - x) * dx + (apple[1] - y) * dy > 0 for dx, dy in DIRECTIONS]
    adjacent = [(x + dx, y + dy) for dx, dy in DIRECTIONS]
    blocked = [max(map(abs, q)) > 10 or q in body[3:] for q in adjacent]
    return np.array(relative + blocked + [heading == d for d in range(4)], dtype=int)


def learn(net, memory):
    s, a, r, nxt, end = map(np.array, zip(*random.sample(memory, 500)))
    y = net.predict(s)
    y[np.arange(500), a] = r + 0.95 * net.predict(nxt).max(axis=1) * (1 - end)
    net.fit(s, y)


def play(num, *, dest=Path("fresh"), on_episode=None):
    if dest is not None:
        dest.mkdir(exist_ok=True)
    random.seed(42)
    np.random.seed(42)
    apple = fruit([(0, 0)])
    distance = sum(z * z for z in apple)
    net = Net()
    eps = 1.0
    replay = deque(maxlen=2500)
    for episode in range(1, num + 1):
        # Match the original reset, including retention of apple and last distance.
        pos, heading, body = (0, 0), None, []
        trace = [[0, 0, 0]]
        state = observation(pos, apple, body, heading)
        for _ in range(10000):
            action = (
                random.randrange(4)
                if np.random.rand() <= eps
                else int(net.predict(state[None, :]).argmax())
            )
            if heading is None or (action - heading) % 4 != 2:
                heading = action
            dx, dy = DIRECTIONS[heading]
            pos = (pos[0] + dx, pos[1] + dy)
            ate = pos == apple
            if ate:
                apple = fruit(body)
                body.append((0, 0))
            if body:
                body = [pos] + body[:-1]
            old = distance
            distance = sum((u - v) ** 2 for u, v in zip(pos, apple))
            end = max(map(abs, pos)) > 10 or pos in body[1:]
            reward = -100 if end else 10 if ate else 1 if distance < old else -1
            trace.append([*pos, reward])
            nxt = observation(pos, apple, body, heading)
            replay.append((state, action, reward, nxt, end))
            state = nxt
            if len(replay) >= 500:
                learn(net, replay)
                if eps > 0.01:
                    eps *= 0.995
            if end:
                break
        if dest is not None:
            (dest / f"42_{episode}.json").write_text(json.dumps(trace))
        print(episode, len(trace) - 1, sum(row[2] == 10 for row in trace), flush=True)
        if on_episode is not None:
            on_episode(episode, net)
    return net


if __name__ == "__main__":
    play(int(sys.argv[1]) if len(sys.argv) > 1 else 320)
