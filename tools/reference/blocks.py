"""Purpose: regenerate the frozen Python rendering reference.
The block lane, from the Python, as JSON.

Every case comes from `test/fixtures/blocks-cases.json` so the TypeScript probe
runs exactly the same ones. Field names are written the way the port spells
them, because the comparison is of VALUES and a name that differs only in case
would read as a difference in what was drawn.
"""
from __future__ import annotations

import json

from metta import parse

from pettagrapher import blocks
from pettagrapher.field import Region

CASES = json.load(open("test/fixtures/blocks-cases.json"))


def profile(rows):
    return [{"x": row.x, "h": row.h} for row in rows]


def box_record(box):
    return {
        "kind": box.kind,
        "path": list(box.path),
        "x": box.x,
        "y": box.y,
        "w": box.w,
        "h": box.h,
        "depth": box.depth,
        "text": box.text,
        "color": box.color,
        "orient": box.orient,
        "fill": box.fill,
        "outline": box.outline,
        "headerException": box.header_exception,
        "children": [box_record(child) for child in box.children],
        "rightProfile": profile(box.right_profile),
        "leftProfile": profile(box.left_profile),
        "role": box.role,
        "scale": box.scale,
        "identity": box.identity,
        "contained": box.contained,
    }


def primitive_record(primitive):
    return {
        "kind": primitive.kind,
        "key": primitive.key,
        "opacity": primitive.opacity,
        "path": primitive.path,
        "tx": primitive.tx,
        "ty": primitive.ty,
        "fill": primitive.fill,
        "stroke": primitive.stroke,
        "strokeWidth": primitive.stroke_width,
        "x": primitive.x,
        "y": primitive.y,
        "text": primitive.text,
        "size": primitive.size,
        "weight": primitive.weight,
        "w": primitive.w,
        "h": primitive.h,
        "dataPath": primitive.data_path,
        "identity": primitive.identity,
    }


def settings_record(s):
    return {
        "fontSize": s.font_size,
        "unitWidth": s.unit_width,
        "unitHeight": s.unit_height,
        "radius": s.radius,
        "radiusAdj": s.radius_adj,
        "cutoff": s.cutoff,
        "canvas": s.canvas,
        "bkgColor": s.bkg_color,
        "backgroundBlockColor": s.background_block_color,
        "outlineBlockColor": s.outline_block_color,
        "formColor": s.form_color,
        "identifierColor": s.identifier_color,
        "literalColor": s.literal_color,
        "stringColor": s.string_color,
        "operatorColor": s.operator_color,
        "spacerefColor": s.spaceref_color,
        "atColor": s.at_color,
        "holeFill": s.hole_fill,
        "holeText": s.hole_text,
        "selectedColor": s.selected_color,
        "selectedAtomColor": s.selected_atom_color,
    }


def region_of(record):
    return Region(
        record["key"],
        record["label"],
        record["style"],
        record["split"],
        tuple(region_of(child) for child in record["children"]),
    )


def refusal(body):
    """What a refusal says, or the answer when there is not one.

    The message only, and with the two function names spelled the way the port
    spells them. A `ValueError` in Python is a `RangeError` in JavaScript and
    `stage_program` is `stageProgram`, and neither is a difference in what was
    refused; what the refusal SAYS is.
    """
    try:
        body()
    except Exception as error:  # noqa: BLE001 - a refusal is the answer here
        said = str(error)
        for was, now in (("place_program", "placeProgram"), ("stage_program", "stageProgram")):
            said = said.replace(was, now)
        return {"error": said}
    return {"error": None}


out = {}

out["settings"] = {
    "site": settings_record(blocks.settings("site")),
    "teal": settings_record(blocks.settings("teal")),
}
out["settings refused"] = refusal(lambda: blocks.settings("sepia"))

out["rects"] = {
    f"{w}x{h}r{r}": blocks.rounded_rect_path(w, h, r) for w, h, r in CASES["rects"]
}

programs = {}
for name, sources in CASES["programs"].items():
    atoms = [parse(source) for source in sources]
    for palette in ("site", "teal"):
        chosen = blocks.settings(palette)
        boxes = blocks.place_program(atoms, chosen)
        keyed = blocks.place_program(
            atoms, chosen, [f"p{index}" for index in range(len(atoms))]
        )
        programs[f"{name}@{palette}"] = {
            "boxes": [box_record(box) for box in boxes],
            "keyed": [box_record(box) for box in keyed],
            "primitives": [
                primitive_record(one) for one in blocks.boxes_to_primitives(boxes, chosen)
            ],
            "bounds": list(blocks.bounds(boxes, chosen)),
            "svg": blocks.block_svg(atoms, palette=palette),
            "marks": [
                {key: value for key, value in blocks.box_marks(boxes)[0].items()},
                blocks.box_marks(boxes)[1],
            ],
        }
out["programs"] = programs
out["place_program refused"] = refusal(
    lambda: blocks.place_program([parse("(a b)")], blocks.SITE_SETTINGS, ["one", "two"])
)

runs = {}
for name, case in CASES["runs"].items():
    turns = [[(cell, parse(source)) for cell, source in turn] for turn in case["turns"]]
    places = [dict(mapping) for mapping in case["places"]]
    regions = [region_of(record) for record in case["regions"]]
    options = {}
    if "width" in case:
        options["width"] = case["width"]
    if "height" in case:
        options["height"] = case["height"]
    if "minScale" in case:
        options["min_scale"] = case["minScale"]
    if "maxGrowth" in case:
        options["max_growth"] = case["maxGrowth"]
    # What the run said each turn did, which is what the identities are filled
    # in from where the alignment finds nothing. Passed here as well as at
    # runtime, or the comparison covers a path neither side ever takes.
    rewrites = [
        [(tuple(one["at"]), tuple(one["from"])) for one in turn]
        for turn in case.get("rewrites", [])
    ]
    staged = blocks.stage_program(turns, places, regions, rewrites=rewrites, **options)
    names, held = blocks._identities(turns, rewrites)
    frames = []
    for frame in staged.frames:
        marks = blocks.box_marks(frame.boxes)
        frames.append(
            {
                "boxes": [box_record(box) for box in frame.boxes],
                "cells": list(frame.cells),
                "regions": frame.regions,
                "marks": [dict(marks[0]), marks[1]],
                "primitives": [
                    primitive_record(one)
                    for one in blocks.boxes_to_primitives(frame.boxes)
                ],
            }
        )
    drawings = [blocks.boxes_to_primitives(frame.boxes) for frame in staged.frames]
    tweens = {}
    for index in range(len(drawings) - 1):
        for amount in CASES["amounts"]:
            tweens[f"{index}@{amount}"] = [
                primitive_record(one)
                for one in blocks.interpolate(
                    drawings[index], drawings[index + 1], amount
                )
            ]
    runs[name] = {
        "stage": list(staged.stage),
        "scale": staged.scale,
        "frames": frames,
        "names": [dict(one) for one in names],
        "held": [sorted(one) for one in held],
        "tweens": tweens,
    }
out["runs"] = runs

refusals = {}
for name, case in CASES["refusals"].items():
    turns = [[(cell, parse(source)) for cell, source in turn] for turn in case["turns"]]
    places = [dict(mapping) for mapping in case["places"]]
    regions = [region_of(record) for record in case["regions"]]
    refusals[name] = refusal(
        lambda turns=turns, places=places, regions=regions: blocks.stage_program(
            turns, places, regions
        )
    )
out["refusals"] = refusals

out["keys"] = {
    key: (None if blocks._structural_path(key) is None else list(blocks._structural_path(key)))
    for key in CASES["keys"]
}
out["leaving"] = {str(a): blocks.leaving(a) for a in CASES["amounts"]}
out["departure"] = blocks.DEPARTURE
out["font"] = blocks.FONT
out["union"] = [
    list(blocks.union((0, 0, 10, 10), (5, 5, 10, 10))),
    list(blocks.union((-4.5, 2.25, 3, 3), (10, -1, 1, 1))),
    list(blocks.union((0, 0, 1, 1), (0, 0, 1, 1))),
]
out["empty bounds"] = list(blocks.bounds([]))

print(json.dumps(out))
