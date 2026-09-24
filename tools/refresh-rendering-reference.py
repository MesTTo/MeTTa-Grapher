"""Purpose: regenerate changed rendering expectations from the independent Python renderer.
Assumes: METTA_PATH and PYTHONPATH select the pinned Python reference kernel.
Owns resources: oracle stdout is closed after each replay; input captures are never regenerated.
[tested: tools/refresh-rendering-reference.py followed by npm test; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""
from contextlib import redirect_stdout
import json
from pathlib import Path
import runpy

for name in ("substitution", "frames", "blocks", "animation", "player", "graph-frames"):
    with open("/dev/null", "w") as quiet, redirect_stdout(quiet):
        result = runpy.run_path(str(Path(__file__).parent / "reference" / f"{name}.py"))
    expected = result["fixture"] if name == "animation" else result["out"]
    path = Path("test/fixtures") / f"{name}-expected.json"
    path.write_text(json.dumps(expected, sort_keys=True))
    print(f"{name}: regenerated {len(expected)} reference groups")
