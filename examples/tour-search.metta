; Purpose: One branch per colour, each matching that colour's loops: every stored edge is judged at once, numbered by the pattern judging it, taken, refused or a near miss, where only $x being both b and c fails; green's branch finds nothing and is pruned, and collapse gathers what is left.

; Coloured edges. A loop is an edge from a node to itself.
(edge a a red)
(edge b c red)
(edge d d blue)
(edge e e blue)

; Draw the branches a search prunes, which a drawing otherwise leaves out.
!(add-atom &mettagrapher (= (setting evaluation show-pruned) True))

!(collapse (let $c (superpose (red blue green)) (match &self (edge $x $x $c) $x)))
