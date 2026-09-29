/**
 * Purpose: one XML character policy and structured paint identity for each SVG.
 * Assumes: the text handed here is whatever a program put in an atom, which is
 *   any string at all rather than something already known to be safe.
 * Guarantees: `escapeText` and `escapeAttr` return a string that can be placed
 *   in element content and in a double-quoted attribute respectively, and
 *   neither can carry a character XML 1.0 refuses.
 *   `inkKey` preserves a paint part's recorded identity in a scoped data
 *   attribute [source 2026-09-29T22:51:49+10:00: `inkKey`].
 * Decides: a character XML cannot carry is WRITTEN as `\uXXXX` rather than
 *   dropped, so a label says what was in it instead of losing it silently.
 * [source: https://www.w3.org/TR/xml/#charsets, the `Char` production;
 *   commit=2615e97487e8bc368d713084d67ae7ad9d065254]
 */

/**
 * A character XML can carry, or an escape for one it cannot.
 *
 * An engine answer can hold any byte a program put in it, and a lone control
 * character makes the whole document unparseable rather than ugly.
 */
export function xmlVisible(value: string): string {
  let out = "";
  for (const character of value) {
    const point = character.codePointAt(0) as number;
    const valid =
      character === "\t" ||
      character === "\n" ||
      character === "\r" ||
      (point >= 0x20 && point <= 0xd7ff) ||
      (point >= 0xe000 && point <= 0xfffd) ||
      (point >= 0x10000 && point <= 0x10ffff);
    out += valid ? character : `\\u${point.toString(16).padStart(4, "0")}`;
  }
  return out;
}

/** Text content, escaped. */
export function escapeText(value: string): string {
  return xmlVisible(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** An attribute value, escaped. */
export function escapeAttr(value: string): string {
  return escapeText(value).replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
}

/** Preserve a paint operation's recorded identity in the exported scene.
 * Nested identities are local to their enclosing data-ink scope. They let
 * continuity checks follow ink without pairing unrelated lookalikes.
 */
export function inkKey(...parts: readonly (string | number)[]): string {
  return `data-ink="${escapeAttr(JSON.stringify(parts))}"`;
}
