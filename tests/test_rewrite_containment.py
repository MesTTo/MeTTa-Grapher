"""Purpose: compare causal rewrite motion in Python and the shipped browser player.
Owns resources: each Node subprocess is joined before its result is inspected.
[tested: pytest tests/test_rewrite_containment.py; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""
import json
import subprocess

import pytest

from mettagrapher.anim import _TRACE_SCRIPT
from mettagrapher.frames import fit_viewport, interpolate, prepare_frame
from mettagrapher.substitution import DEFAULT_SUBSTITUTION_MOTION
from test_graph_parity import _lift_player_functions


@pytest.mark.parametrize("depth", [1, 2, 8, 32])
def test_parent_departure_precedes_the_whole_subtree_in_both_renderers(depth):
    def node(key, parent, x, y):
        return dict(key=key, parent=parent, x=x, y=y, text=key, role="symbol", width=26,
                    fill="#ffffff", border="#000000", borderOpacity=1, textColor="#000000",
                    hollow=False, active=True, control=False, label="", leaf=False)

    ancestor = node("grandparent", None, 0, 0)
    parent = node("removed", "grandparent", 40, 40)
    children = [node(f"child{i}", "removed" if i == 0 else f"child{i-1}", 80, 80 + i * 40) for i in range(depth)]

    def frame(nodes):
        return dict(nodes=nodes, edges=[dict(key=f'{n["parent"]}>{n["key"]}', a=n["parent"], b=n["key"],
                                            colorA="#ffffff", colorB="#ffffff") for n in nodes if n["parent"]],
                    viewport=dict(panX=0, panY=0, scale=1))

    before = frame([ancestor, parent, *children])
    after = frame([ancestor, *[dict(n, parent="grandparent" if i == 0 else n["parent"], x=40, y=n["y"] - 40)
                              for i, n in enumerate(children)]])
    samples = [(0, 0), (.2, .7), (.45, 1), (.4500001, 1.1), (.8, 1.1), (1, 1), (.2, .7)]
    names = ("lerp", "srgbToLinear", "linearToSrgb", "hexToOklab", "oklabToHex", "lerpColor",
             "DEPARTURE", "leaving", "ABSORB_FLOOR", "arcPoint", "singlePlacement", "morphPlacement",
             "departingPlacement", "absorbPlacement", "slotUnder", "slotDepth", "rankedPairs", "findRedex",
             "outgoingSubstitutionTargets", "interpolateSubstitutions", "interpolateTray",
             "interpolateRegions", "fitRegions", "fitViewport", "interpolateTrace")
    # Prepared geometry is input to both renderers, so this isolates interpolation.
    a, b = prepare_frame(before), prepare_frame(after)
    driver = "\n".join([*_lift_player_functions(_TRACE_SCRIPT, names),
        f"const motion={json.dumps(DEFAULT_SUBSTITUTION_MOTION.to_json())};",
        f"const a={json.dumps(a)}, b={json.dumps(b)}, samples={json.dumps(samples)};",
        "console.log(JSON.stringify(samples.map(([t,travel])=>{const f=interpolateTrace(a,b,t,travel);",
        "return {nodes:f.nodes.map(n=>[n.key,n.x,n.y,n.op]),edges:f.edges.map(e=>[e.x1,e.y1,e.x2,e.y2,e.op])};})));",
    ])
    result = subprocess.run(["node"], input=driver, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    for (amount, travel), js in zip(samples, json.loads(result.stdout), strict=True):
        drawn = interpolate(a, b, amount, travel=travel)
        expected = [[n["key"], n["x"], n["y"], n["opacity"]] for n in drawn["nodes"]]
        assert [n[0] for n in js["nodes"]] == [n[0] for n in expected]
        for actual, wanted in zip(js["nodes"], expected, strict=True):
            assert actual[1:] == pytest.approx(wanted[1:])
        assert len(js["edges"]) == len(drawn["edges"])
        for actual, wanted in zip(js["edges"], drawn["edges"], strict=True):
            assert actual == pytest.approx([wanted[k] for k in ("x1", "y1", "x2", "y2", "opacity")])
        if amount <= .45:
            by_key = {n["key"]: n for n in drawn["nodes"]}
            for child in children:
                assert by_key[child["key"]]["x"] == child["x"]
                assert by_key[child["key"]]["y"] == child["y"]


@pytest.mark.parametrize("policy", ["overview", "fixed", "cropped", "unowned"])
def test_camera_fits_expanding_regions_and_respects_reader_views(policy):
    viewport = dict(panX=0, panY=0, scale=1)
    stage = dict(width=800, height=440)
    tray = dict(y=400)
    frame = dict(viewport=viewport, containment=dict(nodes={}, parents={}),
                 regions=[dict(x=10, y=10, width=200, height=100)])
    if policy == "fixed":
        frame["fixedViewport"] = True
    elif policy == "cropped":
        frame["regions"][0]["x"] = -10
    elif policy == "unowned":
        del frame["containment"]
    # Independent extents exercise translation, scaling, and invisible regions.
    regions = [dict(x=-100, y=-50, width=1200, height=800),
               dict(x=-9000, y=-9000, width=1, height=1, opacity=0)]
    args = [frame, frame, viewport, regions, stage, tray]
    script = "\n".join([*_lift_player_functions(_TRACE_SCRIPT, ("fitViewport",)),
                         f"console.log(JSON.stringify(fitViewport(...{json.dumps(args)})));" ])
    result = subprocess.run(["node"], input=script, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    fitted = fit_viewport(*args)
    assert json.loads(result.stdout) == pytest.approx(fitted)
    if policy != "overview":
        assert fitted == viewport
    else:
        region = regions[0]
        for axis, pan, size, limit in (("x", "panX", "width", 800), ("y", "panY", "height", 400)):
            assert fitted[pan] + region[axis] * fitted["scale"] >= 0
            assert fitted[pan] + (region[axis] + region[size]) * fitted["scale"] <= limit
