"""Purpose: replay frozen graph frames through the Python renderer.
Guarantees: input traces and pacing stay unchanged when drawing policy changes.
"""
import json
from pathlib import Path
from pettagrapher.frames import prepare_frame, interpolate, graph_frame_svg
from pettagrapher.motion import DEFAULT_PROGRESS_CURVE, DEFAULT_SETTLE_CURVE
from pettagrapher.raster import _transition_samples


def digest(text):
    raw = text.encode("utf-8")
    value = 0x811C9DC5
    for byte in raw:
        value = ((value ^ byte) * 0x01000193) & 0xFFFFFFFF
    return f"{len(raw)}:{value:08x}"


out = {}
for name, case in json.loads(Path("test/fixtures/player-cases.json").read_text()).items():
    frames = [prepare_frame(frame) for frame in case["frames"]]
    def draw(first, second, amount):
        return graph_frame_svg(interpolate(first, second, DEFAULT_PROGRESS_CURVE.at(amount),
                                          travel=DEFAULT_SETTLE_CURVE.at(amount)),
                               case["width"], case["height"])
    drawings = [draw(frames[0], frames[0], 1)]
    for index, amount, _ in _transition_samples(len(frames), case["perStep"], case["holdMs"], case["morphMs"]):
        drawings.append(draw(frames[index - 1], frames[index], amount))
    out[name] = {"digests": [digest(svg) for svg in drawings],
                 "anchors": {str(index): drawings[index] for index in sorted({0, len(drawings) // 2, len(drawings) - 1})}}
