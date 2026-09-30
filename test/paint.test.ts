/**
 * Purpose: hold the keyed painter to what parsing the whole markup gives, over
 *   generated sequences of keyed drawings, and to parsing no more than the
 *   leaves and open tags that changed.
 * Assumes: @xmldom/xmldom's XML parser gives the same elements for well-formed
 *   markup as the page's HTML parser does inside an svg element; the painter
 *   uses only DOM level 2 methods both implement [source
 *   2026-09-30T12:26:40+10:00: @xmldom/xmldom 0.9.12 importNode, insertBefore,
 *   replaceChild and hasAttributeNS].
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { keyed, serialize, type Markup, type MarkupBranch } from "../src/markup.js";
import { painter, piecesMarkup, separated, type Parse } from "../src/workspace/paint.js";

const SVG = "http://www.w3.org/2000/svg";
const document = new DOMParser().parseFromString(`<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>`, "application/xhtml+xml");

/** Pieces parsed as XML and brought into the test's document, counting every piece parsed. */
function counting(): { parse: Parse; pieces: string[] } {
  const pieces: string[] = [];
  const parse: Parse = (given) => {
    pieces.push(...given);
    const parsed = new DOMParser().parseFromString(piecesMarkup(given), "image/svg+xml");
    return separated(document.importNode(parsed.documentElement!, true) as unknown as Node, given.length);
  };
  return { parse, pieces };
}

/** What parsing the whole markup into an empty host gives, written out. */
function reference(markup: Markup): string {
  const parsed = new DOMParser().parseFromString(`<svg xmlns="${SVG}">${serialize(markup)}</svg>`, "image/svg+xml");
  return written(parsed.documentElement as unknown as Node);
}

/** A node's children written out, one after another. */
function written(parent: Node): string {
  const serializer = new XMLSerializer();
  let out = "";
  for (let node = parent.firstChild; node !== null; node = node.nextSibling) out += serializer.serializeToString(node as never);
  return out;
}

/** A small vocabulary, so keys and markup recur across drawings and are kept or moved. */
const leaf: fc.Arbitrary<string> = fc.array(fc.oneof(
  fc.tuple(fc.constantFrom("a", "b", "c"), fc.integer({ min: 0, max: 2 })).map(([k, x]) => `<rect data-k="${k}" x="${x}"/>`),
  fc.constantFrom("one", "two").map((word) => `<text>${word}</text>`),
  fc.integer({ min: 1, max: 2 }).map((r) => `<g class="c"><circle r="${r}"/></g>`),
), { maxLength: 3 }).map((parts) => parts.join(""));
const key = fc.constantFrom("p", "q", "r", "s", "t");
const group = (depth: number): fc.Arbitrary<MarkupBranch> => fc.record({
  transform: fc.constantFrom("", ` transform="translate(1 2)"`, ` transform="scale(2)"`),
  children: fc.array(fc.tuple(key, depth > 0 ? fc.oneof(leaf, group(depth - 1)) : leaf), { maxLength: 5 }),
}).map(({ transform, children }) => ({ open: `<g${transform}>`, children: keyed(children), close: "</g>" }));
const drawing: fc.Arbitrary<Markup> = fc.oneof(
  { weight: 5, arbitrary: fc.record({ width: fc.constantFrom(10, 20), children: fc.array(fc.tuple(key, fc.oneof(leaf, group(1))), { maxLength: 6 }) })
    .map(({ width, children }): Markup => ({ open: `<svg xmlns="${SVG}" width="${width}">`, children: keyed(children), close: "</svg>" })) },
  { weight: 1, arbitrary: leaf },
);

/** What a drawing leaves under each chain of keys: a leaf's markup, or a branch's open tag and tag name. */
type Part = { readonly leaf: string } | { readonly open: string; readonly tag: string };
function parts(markup: Markup, at = "", into = new Map<string, Part>()): Map<string, Part> {
  if (typeof markup === "string") return into.set(at, { leaf: markup });
  into.set(at, { open: markup.open, tag: markup.close });
  for (const [name, child] of markup.children) parts(child, `${at}/${name}`, into);
  return into;
}

/**
 * How many pieces a paint must parse: a leaf whose markup is new under its
 * keys, a branch that is new or has another tag, taking all it holds with it,
 * and a kept branch whose open tag changed.
 */
function parses(markup: Markup, before: ReadonlyMap<string, Part>, at = "", kept = true): number {
  const was = kept ? before.get(at) : undefined;
  if (typeof markup === "string") return was !== undefined && "leaf" in was && was.leaf === markup ? 0 : 1;
  const stays = was !== undefined && "tag" in was && was.tag === markup.close ? was : null;
  let count = stays !== null && stays.open === markup.open ? 0 : 1;
  for (const [name, child] of markup.children) count += parses(child, before, `${at}/${name}`, stays !== null);
  return count;
}

test("a painted host holds what parsing the whole drawing gives, and a paint parses exactly what is new or changed", () => {
  fc.assert(fc.property(fc.array(drawing, { minLength: 1, maxLength: 6 }), (drawings) => {
    const { parse, pieces } = counting();
    const paint = painter(parse);
    const host = document.createElementNS(SVG, "g") as unknown as Element;
    let before = new Map<string, Part>();
    for (const markup of drawings) {
      pieces.length = 0;
      paint(host, markup);
      assert.equal(written(host), reference(markup));
      assert.equal(pieces.length, parses(markup, before), "parsed exactly the new and changed parts");
      before = parts(markup);
    }
  }), { seed: 30015, numRuns: 400 });
});

test("what a page adds inside a painted drawing lasts until the next paint", () => {
  const { parse } = counting();
  const paint = painter(parse);
  const host = document.createElementNS(SVG, "g") as unknown as Element;
  const markup: Markup = { open: `<svg xmlns="${SVG}">`, children: keyed([["x", `<rect x="1"/>`]]), close: "</svg>" };
  paint(host, markup);
  const root = host.firstChild as Element;
  const rect = root.firstChild as Element;
  root.appendChild(document.createElementNS(SVG, "circle") as unknown as Node);
  paint(host, markup);
  assert.equal(written(host), reference(markup));
  assert.equal(host.firstChild, root, "the svg element is kept");
  assert.equal(root.firstChild, rect, "an unchanged leaf keeps its node");
});

test("keyed children keep their order, drop empty leaves and make a repeated key distinct", () => {
  const children = keyed([["a", "<x/>"], ["b", ""], ["a", "<y/>"], ["a", "<z/>"]]);
  assert.deepEqual(children.map(([name]) => name), ["a", "a\u00001", "a\u00002"]);
  assert.equal(serialize({ open: "<g>", children, close: "</g>" }), "<g><x/><y/><z/></g>");
});
