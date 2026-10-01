/**
 * Purpose: keep an element's content equal to a lane's keyed markup, parsing
 *   only the leaves whose markup changed since the last paint and moving the
 *   nodes it keeps into their new order.
 * Assumes: every leaf and open tag is well-formed SVG markup, as the files the
 *   lanes export are; `parse` answers, for each string it is given, the nodes
 *   that string parses to inside an svg element, ready for the host's document.
 * Guarantees: after `paint(host, markup)` the host's children are what parsing
 *   `serialize(markup)` gives; a leaf whose markup equals the one last painted
 *   under its key keeps its nodes, and a branch keeps its element, taking the
 *   attributes its open tag changed; anything else in a painted element is
 *   removed, so what a page adds between paints lasts until the next one
 *   [tested 2026-09-30T12:38:39+10:00: test/paint.test.ts, 400 generated
 *   sequences through @xmldom/xmldom; tested 2026-09-30T12:37:06+10:00:
 *   tools/workspace-painting.mjs, 900 drawings in Chrome].
 * Owns resources: a WeakMap from each host to what was painted into it, freed
 *   with the host.
 * Time: O(N + C) a paint, N nodes painted and C characters of changed markup
 *   parsed, all changed markup in one parse.
 */
import type { Markup, MarkupChild } from "../markup.js";

/** What one key holds after a paint: a leaf's markup and nodes, or a branch's open tag, element and children. */
type Painted =
  | { readonly markup: string; readonly nodes: readonly Node[] }
  | { readonly open: string; readonly element: Element; readonly children: ReadonlyMap<string, Painted> };

/** Parse each string to its nodes, one array per string, in the order given. */
export type Parse = (pieces: readonly string[]) => Node[][];

/** A paint's plan for one child: what it keeps, and which parsed string supplies what it does not. */
type Planned =
  | { readonly key: string; readonly markup: string; readonly kept: readonly Node[] | null; readonly parsed: number }
  | { readonly key: string; readonly open: string; readonly kept: Element | null; readonly parsed: number;
      readonly children: readonly Planned[] };

/**
 * The element a parse separates pieces with, which no lane writes. An element
 * rather than a comment, because this module is in the browser bundle a deck
 * page inlines in a script element, and `<!--` there puts the HTML parser in
 * its escaped state, which the bundle refuses to carry [source
 * 2026-09-30T23:52:17+10:00: tools/bundle-browser.mjs `FORBIDDEN`, which
 * refused the bundle for `<!--${SEPARATOR}-->` here].
 */
const SEPARATOR = "mg-piece";

/**
 * Parse with the page's own HTML parser, in an svg element as `innerHTML`
 * parses a drawing, so a painted drawing has the elements, namespaces and
 * attribute spellings the whole string would have given it.
 */
export function pageParse(document: Document): Parse {
  const template = document.createElement("template");
  return (pieces) => {
    template.innerHTML = piecesMarkup(pieces);
    return separated(template.content.firstChild!, pieces.length);
  };
}

/** One svg element holding every piece, each followed by a separator. */
export function piecesMarkup(pieces: readonly string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg">${pieces.map((piece) => `${piece}<${SEPARATOR}/>`).join("")}</svg>`;
}

/** The children of a parsed `piecesMarkup`, split at each separator into one array per piece. */
export function separated(wrapper: Node, count: number): Node[][] {
  const groups: Node[][] = [];
  let group: Node[] = [];
  for (let node = wrapper.firstChild; node !== null; node = node.nextSibling) {
    if (node.nodeType === 1 && (node as Element).localName === SEPARATOR) {
      groups.push(group);
      group = [];
    } else group.push(node);
  }
  if (groups.length !== count) throw new RangeError(`parsed ${groups.length} pieces of markup, expected ${count}`);
  return groups;
}

/** A painter over one parser; each host keeps what was painted into it. */
export function painter(parse: Parse): (host: Element, markup: Markup) => void {
  const painted = new WeakMap<Element, ReadonlyMap<string, Painted>>();
  return (host, markup) => {
    const pending: string[] = [];
    const plan = planned([["", markup]], painted.get(host) ?? new Map(), pending);
    const parsed = pending.length === 0 ? [] : parse(pending);
    painted.set(host, applied(host, plan, parsed));
  };
}

/** Each child's plan: kept where its markup or tag is unchanged, else a string to parse. */
function planned(children: readonly MarkupChild[], before: ReadonlyMap<string, Painted>, pending: string[]): Planned[] {
  return children.map(([key, markup]) => {
    const was = before.get(key);
    if (typeof markup === "string") {
      if (was !== undefined && "markup" in was && was.markup === markup) return { key, markup, kept: was.nodes, parsed: -1 };
      pending.push(markup);
      return { key, markup, kept: null, parsed: pending.length - 1 };
    }
    const close = markup.close;
    const kept = was !== undefined && "element" in was && `</${was.element.tagName}>` === close ? was : null;
    // A kept element is parsed again only to read an open tag that changed.
    const parse = kept === null || kept.open !== markup.open;
    if (parse) pending.push(markup.open + close);
    return {
      key, open: markup.open, kept: kept?.element ?? null, parsed: parse ? pending.length - 1 : -1,
      children: planned(markup.children, kept?.children ?? new Map(), pending),
    };
  });
}

/** Put a plan's nodes into `parent` in order, and answer what each key now holds. */
function applied(parent: Element, plan: readonly Planned[], parsed: readonly Node[][]): Map<string, Painted> {
  const future: Node[] = [];
  const now = new Map<string, Painted>();
  for (const one of plan) {
    if ("markup" in one) {
      const nodes = one.kept ?? parsed[one.parsed]!;
      future.push(...nodes);
      now.set(one.key, { markup: one.markup, nodes });
      continue;
    }
    const source = one.parsed < 0 ? null : parsed[one.parsed]![0] as Element;
    const element = one.kept ?? source!;
    if (one.kept !== null && source !== null) copyAttributes(element, source);
    const children = applied(element, one.children, parsed);
    future.push(element);
    now.set(one.key, { open: one.open, element, children });
  }
  arrange(parent, Array.from(parent.childNodes), future);
  return now;
}

/** Give `target` exactly the attributes of `source`, writing only those that differ. */
function copyAttributes(target: Element, source: Element): void {
  for (const attribute of Array.from(target.attributes)) {
    if (!source.hasAttributeNS(attribute.namespaceURI, attribute.localName)) {
      target.removeAttributeNS(attribute.namespaceURI, attribute.localName);
    }
  }
  for (const attribute of Array.from(source.attributes)) {
    if (target.getAttributeNS(attribute.namespaceURI, attribute.localName) !== attribute.value) {
      target.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
    }
  }
}

/*
 * ISC License
 *
 * Copyright (c) 2020, Andrea Giammarchi, @WebReflection
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
 * AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
 * LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
 * OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
 * PERFORMANCE OF THIS SOFTWARE.
 */

/**
 * Turn `parent`'s children `a` into `b` with few DOM operations: common heads
 * and tails are skipped, a swapped pair is exchanged, and otherwise a run of
 * nodes already in their future order is kept while what precedes it is
 * inserted, which is udomdiff's algorithm with its node accessor as identity.
 * [source 2026-09-30T12:24:16+10:00: https://github.com/WebReflection/udomdiff/blob/e58db3ad28b72ade55a14452a73331a0db4d0871/esm/index.js]
 * Time: O(A + B), A and B the two lists' lengths.
 */
function arrange(parent: Node, a: Node[], b: readonly Node[]): void {
  const bLength = b.length;
  let aEnd = a.length;
  let bEnd = bLength;
  let aStart = 0;
  let bStart = 0;
  let map: Map<Node, number> | null = null;
  while (aStart < aEnd || bStart < bEnd) {
    if (aEnd === aStart) {
      // Append what is left, before the node following it in the future list.
      const node = bEnd < bLength ? (bStart ? b[bStart - 1]!.nextSibling : b[bEnd]!) : null;
      while (bStart < bEnd) parent.insertBefore(b[bStart++]!, node);
    } else if (bEnd === bStart) {
      // Remove what is left, unless the future list still holds it.
      while (aStart < aEnd) {
        if (!map || !map.has(a[aStart]!)) parent.removeChild(a[aStart]!);
        aStart++;
      }
    } else if (a[aStart] === b[bStart]) {
      aStart++;
      bStart++;
    } else if (a[aEnd - 1] === b[bEnd - 1]) {
      aEnd--;
      bEnd--;
    } else if (a[aStart] === b[bEnd - 1] && b[bStart] === a[aEnd - 1]) {
      // A swap of the two ends.
      const node = a[--aEnd]!.nextSibling;
      parent.insertBefore(b[bStart++]!, a[aStart++]!.nextSibling);
      parent.insertBefore(b[--bEnd]!, node);
      a[aEnd] = b[bEnd]!;
    } else {
      if (!map) {
        map = new Map();
        let i = bStart;
        while (i < bEnd) map.set(b[i]!, i++);
      }
      const index = map.get(a[aStart]!);
      if (index !== undefined) {
        if (bStart < index && index < bEnd) {
          // How many nodes from here are already in their future order.
          let i = aStart;
          let sequence = 1;
          while (++i < aEnd && i < bEnd && map.get(a[i]!) === index + sequence) sequence++;
          if (sequence > index - bStart) {
            const node = a[aStart]!;
            while (bStart < index) parent.insertBefore(b[bStart++]!, node);
          } else {
            parent.replaceChild(b[bStart++]!, a[aStart++]!);
          }
        } else aStart++;
      } else parent.removeChild(a[aStart++]!);
    }
  }
}
