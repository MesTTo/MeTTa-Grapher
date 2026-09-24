"""Purpose: decode captured semantic frames for independent renderer replays.
Assumes: records contain the public ReductionFrame fields; older captures lack redexes.
[tested: tools/refresh-rendering-reference.py; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""
from metta import parse
from mettagrapher.reduction import Collected, Match, ReductionFrame


def binding_of(record):
    name, value, path = record
    return name, parse(value), tuple(path)


def frame_of(record):
    return ReductionFrame(
        frontier=tuple(parse(source) for source in record["frontier"]),
        kind=record["kind"], label=record["label"],
        focus=None if record["focus"] is None else tuple(record["focus"]),
        slots=None if record["slots"] is None else tuple(record["slots"]),
        collected=tuple(Collected(item["key"], parse(item["atom"]), item["lane"], item["lanes"]) for item in record["collected"]),
        turns=tuple(map(tuple, record["turns"])), spaces=tuple(map(tuple, record["spaces"])),
        matches=tuple(Match(path=match["path"], call=match["call"], atom=parse(match["atom"]),
                            bindings=tuple(map(binding_of, match["bindings"])),
                            carried=tuple(map(binding_of, match["carried"])),
                            holes=tuple(map(binding_of, match["holes"]))) for match in record["matches"]),
        moves=tuple((head, tuple(source), tuple(target)) for head, source, target in record["moves"]),
        redexes=tuple((head, tuple(path), None if promoted is None else tuple(promoted)) for head, path, promoted in record.get("redexes", ())),
    )
