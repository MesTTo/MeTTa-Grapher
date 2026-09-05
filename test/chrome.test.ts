/**
 * Purpose: hold the workspace's chrome to being drawn, not typed.
 * Assumes: the repository is on disk beside the build, which it is when the
 *   suite runs from `build/test`.
 * Guarantees: every icon the application can ask for exists and is geometry;
 *   and no part of the chrome reaches for a character to stand in for a mark.
 */

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ICON_NAMES, ICON_SHAPES } from "../src/workspace/icons.js";

describe("the marks", () => {
  test("every name is geometry on the same grid", () => {
    assert.ok(ICON_NAMES.length > 0);
    for (const name of ICON_NAMES) {
      const shapes = ICON_SHAPES[name];
      assert.ok(shapes.length > 0, `${name} draws nothing`);
      for (const [tag, attributes] of shapes) {
        assert.ok(
          tag === "path" || tag === "rect" || tag === "circle",
          `${name} uses ${tag}, which is not one of the three shapes`,
        );
        if (tag === "path") assert.ok((attributes as { d?: string }).d !== "", `${name} has an empty path`);
      }
    }
  });
});

/**
 * A character standing in for a mark.
 *
 * `So` catches the geometric shapes that were being used as buttons -- the
 * open and filled circles, the two triangles -- and Extended_Pictographic
 * catches the emoji proper. Both are drawn by whichever font the reader's
 * system reaches for, at a weight and colour the page does not choose.
 */
const A_GLYPH_NOT_A_DRAWING = /\p{So}|\p{Extended_Pictographic}/u;

describe("the chrome", () => {
  const root = new URL("../../", import.meta.url);
  const files = [
    ...readdirSync(new URL("src/workspace/", root))
      .filter((name) => name.endsWith(".ts"))
      .map((name) => `src/workspace/${name}`),
    "tools/workspace-page.mjs",
  ];

  test("draws its marks rather than spelling them", () => {
    assert.ok(files.length > 5, "the workspace should have more files than this");
    for (const named of files) {
      const source = readFileSync(fileURLToPath(new URL(named, root)), "utf8");
      const found = A_GLYPH_NOT_A_DRAWING.exec(source);
      assert.equal(
        found,
        null,
        found === null ? "" : `${named} spells a mark as ${JSON.stringify(found[0])}`,
      );
    }
  });
});
