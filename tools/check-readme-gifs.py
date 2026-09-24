"""Purpose: verify generated README animations against their manifest and sources.
Owns resources: each Pillow image is closed after every frame is decoded.
[tested: python tools/check-readme-gifs.py; commit=f5c62c268702fa2f1a5349a2b5218b9e7edee350]
"""
import hashlib
import json
from pathlib import Path

from PIL import Image


root = Path(__file__).resolve().parents[1]
records = json.loads((root / "docs/media/manifest.json").read_text())["records"]
examples = json.loads((root / "examples/index.json").read_text())
expected = {(example["id"], view) for example in examples for view in example["views"]}
assert {(record["example"], record["view"]) for record in records} == expected
assert len(records) == len(expected)
readme = (root / "README.md").read_text()
frames = 0
# Time: O(F*W*H) decoded pixels; space: O(W*H), with one reference frame retained.
for record in records:
    path = root / "docs/media" / record["file"]
    assert f"(docs/media/{record['file']})" in readme, path
    assert hashlib.sha256(path.read_bytes()).hexdigest() == record["sha256"], path
    assert (root / "examples" / f"{record['example']}.metta").read_text() == record["source"], path
    with Image.open(path) as image:
        assert image.n_frames == record["frames"], path
        assert image.size == (record["width"], record["height"]), path
        first, moving = None, False
        for index in range(image.n_frames):
            image.seek(index)
            raster = image.convert("RGB").tobytes()
            if first is None:
                first = raster
            else:
                moving |= raster != first
        assert moving, path
        frames += image.n_frames
print(f"Decoded {frames} frames across {len(records)} moving GIFs; hashes, dimensions and canonical sources match.")
