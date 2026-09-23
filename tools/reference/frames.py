"""Purpose: regenerate the frozen Python rendering reference.
Every frame fixture interpolated and drawn, from the Python."""
import json, pathlib
from mettagrapher.frames import prepare_frame, interpolate, graph_frame_svg
out = {}
for case in json.loads(pathlib.Path("test/fixtures/frames.json").read_text()):
    first = prepare_frame(case["first"])
    second = prepare_frame(case["second"])
    for amount in (0.0, 0.2, 0.45, 0.5, 0.8, 1.0):
        drawn = interpolate(first, second, amount, travel=amount)
        out[f"{case['name']}@{amount:.2f}"] = {
            "nodes": [{k: (list(map(list, v)) if k == "points" else v) for k, v in n.items()} for n in drawn["nodes"]],
            "edges": drawn["edges"],
            "viewport": drawn["viewport"],
            "regions": drawn["regions"],
            "tray": drawn["tray"],
            "redex": (None if drawn["redex"] is None else {
                "opacity": drawn["redex"]["opacity"],
                "shapes": [{**s, "points": list(map(list, s["points"]))} for s in drawn["redex"]["shapes"]]}),
            "svg": graph_frame_svg(drawn, 800, 440),
        }
print(json.dumps(out, sort_keys=True))
