# A long run reaches the page

A backward chainer over demo0.mm records in the workspace's worker
([a recording within its budget](2026-10-01-a-recording-within-its-budget.md))
and then never reached the page: after 91 s its card read "Failed to execute
'postMessage' on 'DedicatedWorkerGlobalScope': Data cannot be cloned, out of
memory".

## What was sent

The worker posts a program's laid-out run to the page as one structured
clone. demo0's run is 821 graph frames of 1045 nodes each on
average, 857,833 nodes and 822,559 edges in all, and the clone wrote every one
of them, 1552.5 MiB. Not one record was shared with the frame before,
though a step redraws most of a program as it was. The clone's buffer doubles
as it grows and cannot pass the largest allocation Chrome's partition
allocator makes, so a message that size cannot be sent at all.

## What a frame shares

A frame now holds the frame before's record wherever it repeats it, as a
persistent data structure shares with the version before it whatever an update
leaves alone. `shareFrom` in `src/share.ts` hands a value the parts it repeats
from the value before it:

- a field's partner is the field of the same name;
- an element's partner is the element with the same key where both arrays'
  elements carry distinct string keys, and the element at the same index
  otherwise;
- a part deep-equal to its partner becomes that partner, in place, so sharing
  a frame costs no second copy of it.

Two objects are partners only if they have one prototype: a structured clone
turns an object with a null prototype into an ordinary one, and pairing them
would change a part's prototype.

`reductionGraphFrames` and `positionGraphSpaces` share each frame with the one
before once every pass has written it, and `framePreparer` makes one slot for
a node object it has already prepared. The worker's codec already kept a
record met twice as one, and the structured clone writes a back-reference for
each repeat, so the page receives one copy of each. demo0's run now goes
across in 149.3 MiB.

Nothing may write into a frame once it is answered, since a shared record is
every sharer's; nothing did.

## What was checked

`test/share.test.ts` holds `shareFrom` to its law over values generated through
`structuredClone`, as the layout and the clone make them: the result is
deep-equal to the value it was given, the value before is never written into,
a copy of the value before comes back as the value before part for part, one
changed part leaves every part off its path shared, and records keyed by a
string pair by key wherever they stand. Over factorial, join and collapse every
node a frame repeats from the frame before is that frame's node, laid out and
placed.

The sizes on this page were measured with probes on the branches these changes
were written on, before they were rebased onto the branch they landed from,
and were not measured again there.
