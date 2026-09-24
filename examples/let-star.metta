; Purpose: Compare sequential bindings with bindings from a selected pattern.
!(let* (($x 3) ($y (* $x 4))) (+ $x $y))
!(case (some 7) (((some $x) (+ $x 1)) (none 0)))
