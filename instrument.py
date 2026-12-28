"""Create a sibling of the upstream program that logs Snake paths. Never modify the original."""

from pathlib import Path
import sys

source = Path(sys.argv[1] if len(sys.argv) > 1 else "upstream-snake/agent_1.py")
out = source.with_name("agent_with_traces.py")
raw = source.read_text(encoding="utf-8")


def replace_once(anchor, new):
    global raw
    if raw.count(anchor) != 1:
        raise ValueError(f"Upstream version differs at {anchor!r}. No output written.")
    raw = raw.replace(anchor, new)


reset = "        state = env.reset()"
step = "            next_state, reward, done, _ = env.step(action)"
save = "        sum_of_rewards.append(score)"
replace_once(reset, reset + "\n        trace = [[0, 0, 0]]")
replace_once(
    step,
    step
    + "\n            trace.append([round(env.snake.xcor()/20), round(env.snake.ycor()/20), reward])",
)
replace_once(
    save,
    save + """
        if e + 1 in (10, 16, 80, 120, 160, 240, 320):
            (folder / f"42_{e+1}.json").write_text(json.dumps(trace))""",
)
replace_once(
    "    ep = 50",
    """    import json
    from pathlib import Path
    folder = Path("upstream-records")
    folder.mkdir(exist_ok=True)
    random.seed(42)
    np.random.seed(42)
    ep = 320""",
)
compile(raw, str(out), "exec")
with out.open("x", encoding="utf-8") as stream:
    stream.write(raw)
print(out)
