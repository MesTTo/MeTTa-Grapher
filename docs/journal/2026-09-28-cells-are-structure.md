# Cells are structure

On `5c45a18`, the page rejected `(pi 3.14)` followed by
`!(match &self (pi $x) $x)` with
`RangeError: frame 0 draws s1:(pi 3, which no region of the run holds`.
The documentation imported by `lib_derived` failed at the period after
"no more." in `once`'s description. Both were reproduced through
`engineService.reduce`, the page's entry point, at
2026-09-28T23:05:21+10:00.

`traceFrame` recovered each node's cell from its root key by cutting at the
first dot. `cellOf` repeated that inference when no cell or slot was supplied.
A stored cell includes the atom's text, so a dot is data there. Rekeying also
makes a node's identity independent of its location. The root slot now travels
down the graph at construction; `TraceNode` requires both cell and slot, and
`cellOf` refuses missing ownership. The untouched-forms test uses the same
structural accessor instead of keeping a second key parser.

A tilde inside stored text exposed the related ownership assumption. `slotOf`
uses the existing `callCell` grammar: only an `h<n>~<mark>` is a call branch.
Stored atoms and state handles are opaque. Scaling, regions, source-space
ownership, dragging and rule lookup share that rule. An answer key's `#`
still belongs to the separate collected-answer identifier grammar; it is
never used to recover a drawn node's cell.

At 2026-09-28T23:13:51+10:00, snapshot `c45c965` built and passed all 170
targeted tests in battery 2. The new property checks 100 stored atoms with
dots, tildes, brackets, commas, quotes and other separators, including rekeyed
nodes. The runtime regressions lay out the float, quoted documentation and
the actual `lib_derived` import in both lanes. All 1,913 nodes in the captured
stage inputs already carry cell and slot, so those inputs need no migration.
