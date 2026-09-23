"""Purpose: regenerate the frozen Python rendering reference.
The block lane's animation, from the Python, as JSON.

Every case comes from `test/fixtures/animation-cases.json`, so the TypeScript
probe animates exactly the same frames with exactly the same pacing. The cases
were CAPTURED at the moment `_block_animation` was called, by spying on it while
`reduction_svgs` rendered each program, so they are what the real pipeline
produces rather than a re-derivation of it; `--capture` re-captures them.

Re-capturing is a deliberate step rather than something this does every run,
because `hyperpose` is real concurrency: two captures of the same program differ,
one of them by 253 frames against 225 [measured 2026-09-05]. Replaying a frozen
capture makes the two sides a same-input comparison, which is what the rest of
`ai-tmp/port` does too.

Field names are written the way the port spells them, because the comparison is
of VALUES and a name that differs only in case would read as a difference in
what was drawn.

`--camera-release <x>` renders every case at a non-default camera release, which
is what shows that the lane obeys the setting, and `--pack-effort <x>` at a
non-default packing effort, which is what shows that this lane has no packer to
search: neither flag reads or writes the frozen answer.
"""
from __future__ import annotations

import hashlib
import json
import sys
from dataclasses import replace

from metta import MeTTa, parse

from mettagrapher import analysis, color, raster
from mettagrapher.activation import ActivationGlow
from mettagrapher.motion import ProgressCurve, SettleCurve
from mettagrapher.reduction import Collected, Match, ReductionFrame
from mettagrapher.substitution import SubstitutionMotion

CASES_PATH = "test/fixtures/animation-cases.json"
EXPECTED_PATH = "test/fixtures/animation-expected.json"

SOURCES = {
    "one call": "!(+ 2 (* 2 20))",
    "several calls and a stored fact": """(the-answer 42)
!(+ 2 (* 2 20))
!(pick 5)""",
    "an equation firing": """(= (twice $x) (* 2 $x))
!(twice 21)""",
    "a recursive call": """(= (fact $n) (if (> $n 0) (* $n (fact (- $n 1))) 1))
!(fact 3)""",
    "a hyperpose that fans and collects": (
        "!(collapse (hyperpose ((+ 1 2) (+ 3 4) (* 2 5))))"
    ),
    "a fan whose branches each answer": """(= (colour red) warm)
(= (colour blue) cool)
(= (colour green) fresh)
!(hyperpose ((colour red) (colour blue) (colour green)))""",
    "two spaces": """!(bind! &store (new-space))
!(add-atom &store (kv key 7))
!(match &store (kv key $v) $v)""",
    "answers filling the belt": """(= (colour red) warm)
(= (colour blue) cool)
(= (colour green) fresh)
(= (colour amber) glow)
!(superpose ((colour red) (colour blue) (colour green) (colour amber)))
!(superpose (alpha beta gamma delta epsilon))""",
    # Eight answers too wide for the nominal stage: the stage grows to 2136 to
    # hold the widest one, and the image then comes back down because the whole
    # animation would not fit the pixel budget.
    "answers so long the stage grows to hold them": (
        "!(superpose (a-longer-answer-name-one a-longer-answer-name-two"
        " a-longer-answer-name-three a-longer-answer-name-four"
        " a-longer-answer-name-five a-longer-answer-name-six"
        " a-longer-answer-name-seven a-longer-answer-name-eight))"
    ),
    # And thirty answers off a call NARROW enough that the stage stays near its
    # nominal width, so the belt runs out of window and says how many scrolled
    # off the back of it. The count matters: the stage grows with the program
    # and the belt window grows with the stage, so a call wide enough to produce
    # thirty answers in one term would widen the belt enough to hold them.
    "a belt that has to hide answers": (
        "\n".join(f"(item x{n})" for n in range(30))
        + "\n!(match &self (item $x) $x)"
    ),
    "a program that has to be magnified": """(= (fib $n) (if (< $n 2) $n (+ (fib (- $n 1)) (fib (- $n 2)))))
(note this-program-is-wide-enough-to-need-magnifying)
(another stored fact with a long tail of symbols in it)
!(fib 5)""",
    "a conditional": "!(if (== 2 0) yes no)",
    # The one input that tells Python's `len`, which counts code points, from
    # JavaScript's `String.length`, which counts UTF-16 units. Five expressions
    # in `src/substitution.ts` and `src/frames.ts` measured a travelling value
    # the second way and drew this pill 69.08 units wide where the run draws it
    # 40.80; `layout.codePoints` is what they call now.
    "an astral symbol bound into an equation": (
        "(= (hold $x) (kept $x))\n!(hold \U0001d518\U0001d518\U0001d518)"
    ),
    "a program whose belt is never drawn": (
        "(just-data 1)\n(more-data 2)\n!(match &self (missing $x) $x)"
    ),
}


# ----------------------------------------------------------------- capturing


def binding_record(binding):
    name, value, path = binding
    return [name, str(value), list(path)]


def collected_record(item):
    return {
        "key": item.key,
        "atom": str(item.atom),
        "lane": item.lane,
        "lanes": item.lanes,
    }


def match_record(match):
    return {
        "path": match.path,
        "call": match.call,
        "atom": str(match.atom),
        "bindings": [binding_record(one) for one in match.bindings],
        "carried": [binding_record(one) for one in match.carried],
        # Where each value LANDS in the equation, in the order it is written.
        "holes": [binding_record(one) for one in match.holes],
    }


def frame_record(frame):
    return {
        "frontier": [str(atom) for atom in frame.frontier],
        "kind": frame.kind,
        "label": frame.label,
        "focus": None if frame.focus is None else list(frame.focus),
        "slots": None if frame.slots is None else list(frame.slots),
        "collected": [collected_record(item) for item in frame.collected],
        "turns": [list(pair) for pair in frame.turns],
        "spaces": [list(pair) for pair in frame.spaces],
        "matches": [match_record(match) for match in frame.matches],
        "moves": [
            [head, list(source), list(target)] for head, source, target in frame.moves
        ],
    }


def pacing_record(pacing):
    return {
        "width": pacing.width,
        "perStep": pacing.per_step,
        "holdMs": pacing.hold_ms,
        "morphMs": pacing.morph_ms,
        "motion": pacing.motion.to_json(),
        "activation": pacing.activation.to_json(),
        "progressCurve": list(pacing.progress_curve.samples),
        "settleCurve": list(pacing.settle_curve.samples),
        "cameraRelease": pacing.camera_release,
        "minScale": pacing.min_scale,
        "maxGrowth": pacing.max_growth,
        "drift": pacing.drift,
        "packEffort": pacing.pack_effort,
    }


def capture() -> dict:
    """Every program's frames and pacing, taken as `_block_animation` got them."""
    captured: list[dict] = []
    real = raster._block_animation

    def spy(semantic_frames, pacing):
        captured.append({"frames": list(semantic_frames), "pacing": pacing})
        return real(semantic_frames, pacing)

    raster._block_animation = spy
    runs: dict[str, dict] = {}
    for name, source in SOURCES.items():
        before = len(captured)
        try:
            raster.reduction_svgs(source, view="blocks")
        except Exception as error:  # noqa: BLE001 - a refusal is reported, not hidden
            print(f"{name}: {type(error).__name__}: {error}", file=sys.stderr)
        if len(captured) == before:
            print(f"{name}: _block_animation was never reached", file=sys.stderr)
            continue
        runs[name] = captured[before]
    raster._block_animation = real
    return {
        name: {
            "frames": [frame_record(frame) for frame in run["frames"]],
            "pacing": pacing_record(run["pacing"]),
        }
        for name, run in runs.items()
    }


# ----------------------------------------------------------------- replaying


def binding_of(record):
    name, value, path = record
    return (name, parse(value), tuple(path))


def frame_of(record) -> ReductionFrame:
    return ReductionFrame(
        frontier=tuple(parse(source) for source in record["frontier"]),
        kind=record["kind"],
        label=record["label"],
        focus=None if record["focus"] is None else tuple(record["focus"]),
        slots=None if record["slots"] is None else tuple(record["slots"]),
        collected=tuple(
            Collected(item["key"], parse(item["atom"]), item["lane"], item["lanes"])
            for item in record["collected"]
        ),
        turns=tuple((slot, turn) for slot, turn in record["turns"]),
        spaces=tuple((slot, name) for slot, name in record["spaces"]),
        matches=tuple(
            Match(
                path=match["path"],
                call=match["call"],
                atom=parse(match["atom"]),
                bindings=tuple(binding_of(one) for one in match["bindings"]),
                carried=tuple(binding_of(one) for one in match["carried"]),
                holes=tuple(binding_of(one) for one in match["holes"]),
            )
            for match in record["matches"]
        ),
        moves=tuple(
            (head, tuple(source), tuple(target))
            for head, source, target in record["moves"]
        ),
    )


def camel_to_snake(name: str) -> str:
    return "".join("_" + one.lower() if one.isupper() else one for one in name)


def pacing_of(record) -> raster.Pacing:
    return raster.Pacing(
        width=record["width"],
        per_step=record["perStep"],
        hold_ms=record["holdMs"],
        morph_ms=record["morphMs"],
        motion=SubstitutionMotion(
            **{camel_to_snake(key): value for key, value in record["motion"].items()}
        ),
        activation=ActivationGlow(**record["activation"]),
        progress_curve=ProgressCurve(tuple(record["progressCurve"])),
        settle_curve=SettleCurve(tuple(record["settleCurve"])),
        camera_release=record["cameraRelease"],
        min_scale=record["minScale"],
        max_growth=record["maxGrowth"],
        drift=record["drift"],
        pack_effort=record["packEffort"],
    )


release = None
if "--camera-release" in sys.argv:
    release = float(sys.argv[sys.argv.index("--camera-release") + 1])
effort = None
if "--pack-effort" in sys.argv:
    effort = float(sys.argv[sys.argv.index("--pack-effort") + 1])

if "--capture-only" in sys.argv:
    # One case, merged into the record rather than replacing it. A full
    # re-capture rewrites every case, and `hyperpose` is real concurrency, so it
    # would move a record the rest of the comparison is already pinned to.
    wanted = sys.argv[sys.argv.index("--capture-only") + 1]
    if wanted not in SOURCES:
        raise SystemExit(f"{wanted!r} is not one of the programs in SOURCES")
    SOURCES = {wanted: SOURCES[wanted]}
    merged = json.load(open(CASES_PATH))
    merged.update(capture())
    with open(CASES_PATH, "w") as handle:
        json.dump(merged, handle, sort_keys=True)
elif "--capture" in sys.argv:
    with open(CASES_PATH, "w") as handle:
        json.dump(capture(), handle, sort_keys=True)

CASES = json.load(open(CASES_PATH))

# The engine's own reader classes and head surface, read exactly as
# `analysis.prepare` reads them before any program is drawn: `bind!`, `add-atom`
# and `superpose` are operators to the drawing only once this is done, and a
# replay that skipped it drew them as plain symbols.
engine = MeTTa()
_space = engine.space("&pg-animation")
color.learn_heads(analysis.engine_heads(_space))
color.learn_tokens(analysis.reader_tokens(_space))

out: dict[str, dict] = {}
fixture: dict[str, dict] = {}
for name, case in CASES.items():
    pacing = pacing_of(case["pacing"])
    if release is not None:
        pacing = replace(pacing, camera_release=release)
    if effort is not None:
        pacing = replace(pacing, pack_effort=effort)
    frames, durations, width, height = raster._block_animation(
        [frame_of(record) for record in case["frames"]], pacing
    )
    out[name] = {
        "durations": list(durations),
        "width": width,
        "height": height,
        "frames": list(frames),
    }
    fixture[name] = {
        "durations": list(durations),
        "width": width,
        "height": height,
        "count": len(frames),
        "digests": [
            hashlib.sha256(frame.encode("utf-8")).hexdigest() for frame in frames
        ],
        # Three whole frames, so a digest that differs can be read as a picture
        # rather than only as a number that does not match: the settled opening,
        # a frame from the middle, and the settled end.
        "whole": {
            "0": frames[0],
            str(len(frames) // 2): frames[len(frames) // 2],
            str(len(frames) - 1): frames[-1],
        },
    }

if release is None and effort is None:
    with open(EXPECTED_PATH, "w") as handle:
        json.dump(fixture, handle, sort_keys=True)

print(json.dumps(out))
