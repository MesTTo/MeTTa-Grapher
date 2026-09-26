# Runnable examples

The `.metta` files here are the programs in the Examples workspace, the example
chooser, and the README GIFs. Edit a file and run `npm run docs:gifs` to rebuild
its animations and the README demonstration section. `index.json` supplies the
titles, topics, purpose of each example and exported views. It holds no recordings.

Each program earns its place through a distinct mechanism: recursive rule
replacement, nested pattern movement, relational matching, sequential binding,
branching and collection, changing spaces, higher-order expression processing,
or grounded runtime values. Graph and Blocks are independent views of those
programs; factorial demonstrates both without duplicating its source.

The prior 54 teaching cases remain in `test/fixtures/catalog-cases.json` and run
through the semantic regression suite. Reducing the visible examples does not
delete their expected results or tests. This is a compact introduction, not a
claim that every PeTTa operation is available in the browser.

The binding and stream examples adapt the rules in
[MeTTa Examples at 8873433](https://github.com/MesTTo/MeTTa-Examples/tree/8873433badf622e8d58cfaa09fef3b34d6ba8552).
In particular, see [let*](https://github.com/MesTTo/MeTTa-Examples/blob/8873433badf622e8d58cfaa09fef3b34d6ba8552/ch07-control-flow/07-03-let-and-sequencing/01-letstar.metta)
and [superpose/collapse](https://github.com/MesTTo/MeTTa-Examples/blob/8873433badf622e8d58cfaa09fef3b34d6ba8552/ch06-many-answers/04-supercollapse.metta).
The bounded `upto` definition comes from
[TSMeTTa's streaming example](https://github.com/MesTTo/TSMeTTa/blob/ac05c48b0b3cadc27fb78994d32339eeb22b0d1a/examples/streaming.metta).
Runtime answers always come from the installed TSMeTTa engine.

After generation, `npm run docs:check` (`tools/check-readme-gifs.mjs`) checks each
animation's file hash, dimensions and agreement with these sources, and decodes its
frames until one differs from the first to show that it moves.
