"""Use the upstream environment and agent with a NumPy network and no GUI."""

from pathlib import Path
import os, sys, shutil, subprocess

base = Path(sys.argv[1] if len(sys.argv) > 1 else "upstream-snake")
out = Path("local-run")
out.mkdir(exist_ok=True)
env = (base / "snake_env.py").read_text()
env = env.replace("import turtle", "import headless as turtle").replace(
    "class Snake(gym.Env):", "class Snake:"
)
env = "\n".join(
    line
    for line in env.splitlines()
    if not line.startswith(("import gym", "from gym")) and line.strip() != "self.seed()"
)
env = env.replace("WIDTH/2", "WIDTH//2").replace("HEIGHT/2", "HEIGHT//2")
(out / "snake_env.py").write_text(env)
s = (base / "agent_with_traces.py").read_text()
s = "\n".join(
    line
    for line in s.splitlines()
    if not any(
        line.startswith(prefix)
        for prefix in ["from keras", "from plot_script", "import matplotlib"]
    )
    and not line.strip().startswith("plot_result(")
)
s = (
    "from model import Net\n"
    + s[: s.index("        model = Sequential")]
    + "        return Net()\n"
    + s[s.index("    def remember") :]
)
if len(sys.argv) > 2:
    s = s.replace("    ep = 320", "    ep = " + str(int(sys.argv[2])))
(out / "run.py").write_text(s)
for name in ["headless.py", "model.py"]:
    shutil.copyfile(name, out / name)
subprocess.run(
    [sys.executable, "-u", str(out / "run.py")],
    check=True,
    env={**os.environ, "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1"},
)
