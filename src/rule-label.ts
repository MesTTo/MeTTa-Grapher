/**
 * Purpose: name a drawn rewrite rule and, when firings() counts it, its firing.
 * Assumes: a count is a positive safe integer, as src/regions.ts firings()
 *   produces; undefined means the box fires only once [source
 *   2026-09-29T17:17:05+10:00: src/regions.ts firings].
 * Decides: ρ names the rule; superscript decimal digits count its applications.
 *   [source 2026-09-29T17:17:05+10:00:
 *   docs/journal/2026-09-05-porting-onto-metta-node.md, "saying which firing a rule box is"].
 * Guarantees: both lanes and exported drawings retain firings()'s counts
 *   [tested 2026-09-29T17:34:02+10:00: test/rule-label.test.ts].
 */

/**
 * The rule notation ρ : l → r (Terese, Term Rewriting Systems, CUP 2003,
 * chapter 2, ISBN 9780521391153). The superscript is this drawing's count of
 * applications at a call, not a subscript identifying a different rule.
 * Time and space: Θ(d), d decimal digits in the firing count.
 */
export function ruleLabel(firing?: number): string {
  return firing === undefined ? "ρ" : `ρ${String(firing).replace(/\d/g, (digit) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(digit)]!)}`;
}
