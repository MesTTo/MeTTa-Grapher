/**
 * Purpose: the three things every element in this workspace is built with.
 * Assumes: a DOM.
 * Guarantees: `element` sets attributes and text without ever parsing markup,
 *   so a program's NAME cannot become part of the page. Only a drawing this
 *   package produced is written as markup, through `draw`.
 * Fails when: never.
 */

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
