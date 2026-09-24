"""Purpose: replay frozen semantic traces through Python's graph frame builder.
Guarantees: captures and packing policies stay fixed; only expected output is regenerated.
[source: ai-tmp/port/graphframes_py.py repair_field and structure; commit=6d247bbc0974c2164cb4686734c2b57e0809898b]
[tested: test/graph-frames.test.ts; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""
import inspect
import json
from pathlib import Path
from metta import MeTTa
from mettagrapher import analysis, anim, color, field
from mettagrapher.substitution import SubstitutionMotion
from tools.reference_semantic import frame_of

# Retain the established oracle's active-form separation correction, which the
# TypeScript packer already applies. The frozen input remains unchanged.
source = inspect.getsource(field.settle)
old = "    separated = [form for form in order if not negligible(form, rect, floor)]"
assert source.count(old) == 1
stock = field.settle
exec(compile(source.replace(old, "    separated = [form for form in order if form.cell in live or not negligible(form, rect, floor)]"), "field.py<reference>", "exec"), field.__dict__)

engine = MeTTa()
space = engine.space("&graph-reference")
color.learn_heads(analysis.engine_heads(space))
color.learn_tokens(analysis.reader_tokens(space))
out = {"exact": {}, "structure": {}, "passes": {}}
try:
    for name, case in json.loads(Path("test/fixtures/graph-frames-cases.json").read_text()).items():
        options = case["options"]
        def build(effort):
            return anim.reduction_graph_frames([frame_of(frame) for frame in case["semantic"]], SubstitutionMotion(**case["motion"]),
                min_scale=options["minScale"], max_growth=options["maxGrowth"], camera_release=options["cameraRelease"], drift=options["drift"], effort=effort)
        out["exact"][name] = build(0.0)
        frames = build(options["effort"])
        out["structure"][name] = {
            "nodes": [[[n["key"], n["parent"], n["cell"], n["slot"], n["text"], n["role"], n.get("state")] for n in frame["nodes"]] for frame in frames],
            "edges": [[edge["key"] for edge in frame["edges"]] for frame in frames],
            "emerges": [frame["emerges"] for frame in frames],
            "regions": [sorted(r["key"] for r in frame.get("regions", ())) for frame in frames],
            "tray": [[item["key"] for item in (frame.get("tray") or {}).get("items", ())] for frame in frames],
            "substitutions": [[[r["variable"], r["value"], r["cell"], r["sourceKey"], r["targetKey"], len(r.get("trail") or ())] for r in frame["substitutions"]] for frame in frames],
            "sources": [len(frame.get("substitutionSources") or ()) for frame in frames],
        }
    for name, case in json.loads(Path("test/fixtures/graph-frames-passes.json").read_text()).items():
        frames = [{"nodes": [dict(n) for n in f["nodes"]], "edges": [], "regions": [dict(r) for r in f["regions"]],
                   "viewport": {"scale": 1., "panX": 0., "panY": 0.}, anim._HOLDERS: dict(holder)}
                  for f, holder in zip(case["frames"], case["holders"], strict=True)]
        anim._anchored(frames)
        anim._fitted_cameras(frames, tuple(case["stage"]), case["inset"], case["release"])
        out["passes"][name] = {"nodes": [[[n["key"], n["x"], n["y"]] for n in f["nodes"]] for f in frames], "viewports": [f["viewport"] for f in frames]}
finally:
    field.settle = stock
