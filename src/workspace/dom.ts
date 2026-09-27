/**
 * Purpose: the five things every element in this workspace is built with.
 * Assumes: a DOM.
 * Guarantees: `element` sets attributes and text without ever parsing markup,
 *   so a program's NAME cannot become part of the page. Only a drawing this
 *   package produced is written as markup, through `draw`.
 * Fails when: never.
 */

import { faceProperties, type Face } from "../typefaces.js";

/** One element, with its attributes and children. */
export function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  attributes: Record<string, string> = {},
  children: readonly (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const made = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  for (const child of children) {
    made.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return made;
}

/** The namespace an SVG element has to be made in to be drawn at all. */
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * One SVG element, with its attributes and children.
 *
 * Separate from `element` because an SVG element made with `createElement` is
 * an unknown HTML element that lays out as nothing: the namespace is what makes
 * it drawable, not the tag.
 */
export function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string> = {},
  children: readonly Element[] = [],
): SVGElementTagNameMap[K] {
  const made = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  for (const child of children) made.append(child);
  return made;
}

/**
 * A drawing this package produced, put on the page.
 *
 * The one place markup is parsed. Everything it writes came out of
 * `graphFrameSvg`, whose text goes through `escapeText` and `escapeAttr`, so a
 * program that names a node `<script>` draws a node called `<script>`.
 */
export function draw(into: HTMLElement, svg: string): void {
  into.innerHTML = svg;
}

/** The element for a selector, or a refusal naming it. */
export function only<E extends Element>(root: ParentNode, selector: string): E {
  const found = root.querySelector<E>(selector);
  if (found === null) throw new RangeError(`the page has no ${selector}`);
  return found;
}

/** An element's text set in a face, as a drawing sets the same text. */
export function setFace(node: HTMLElement, face: Face): void {
  for (const [name, value] of Object.entries(faceProperties(face))) node.style.setProperty(name, value);
}
