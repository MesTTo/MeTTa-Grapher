"""Purpose: regenerate the frozen Python rendering reference.
The substitution motion, from the Python, over shared fixtures."""
import json, pathlib
from metta import parse
from mettagrapher.substitution import (
    DEFAULT_SUBSTITUTION_MOTION, geometry_records, interpolate_substitutions,
    substitution_records, substitution_overlay_svg, _miniature, trail_arc, TrailHop,
)
from mettagrapher.canonical import canonical_atom

fixtures = json.loads(pathlib.Path("test/fixtures/substitution.json").read_text())
out = {}

out["miniature"] = {
    source: _miniature(canonical_atom(parse(source)))
    for source in fixtures["miniatures"]
}
out["records"] = {
    case["name"]: substitution_records(
        tuple((b["name"], parse(b["value"]), tuple(b["path"])) for b in case["bindings"])
    )
    for case in fixtures["bindings"]
}
geometry = {}
for case in fixtures["routes"]:
    groups = [
        {"from": g["from"], "into": g["into"],
         "bindings": substitution_records(
             tuple((b["name"], parse(b["value"]), tuple(b["path"])) for b in g["bindings"]))}
        for g in case["groups"]
    ]
    records = geometry_records(groups, case["nodes"], token_surface=case.get("surface", "graph"))
    geometry[case["name"]] = [dict(r) for r in records]
out["geometry"] = geometry

moved = {}
for case in fixtures["routes"]:
    groups = [
        {"from": g["from"], "into": g["into"],
         "bindings": substitution_records(
             tuple((b["name"], parse(b["value"]), tuple(b["path"])) for b in g["bindings"]))}
        for g in case["groups"]
    ]
    records = geometry_records(groups, case["nodes"], token_surface=case.get("surface", "graph"))
    first = tuple({**r, "phase": "source"} for r in records)
    second = tuple({**r, "phase": "transfer"} for r in records)
    for amount in (0.0, 0.25, 0.5, 0.75, 1.0):
        for morph in (False, True):
            placements = interpolate_substitutions(
                first, second, amount, DEFAULT_SUBSTITUTION_MOTION, morph_source=morph)
            # camelCase and a whole float spelled `0.0`, so the two dumps line
            # up on names and keys and the comparison is about the values.
            def camel(name):
                head, *rest = name.split("_")
                return head + "".join(part.title() for part in rest)
            moved[f"{case['name']}@{amount:.2f}/{morph}"] = {
                "placements": [
                    {camel(k): (list(v) if isinstance(v, tuple) else v)
                     for k, v in p.__dict__.items() if k != "trail"}
                    for p in placements
                ],
                "svg": substitution_overlay_svg(placements),
            }
out["interpolated"] = moved
out["trailArc"] = [
    trail_arc(TrailHop(h["x"], h["y"], h["value"], h["role"], h["width"], h["scale"]),
              h["toX"], h["toY"], h["bend"])
    for h in fixtures["hops"]
]
print(json.dumps(out, sort_keys=True, default=lambda o: o.__dict__))
