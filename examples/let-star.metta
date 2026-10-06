; Purpose: Compare sequential bindings with bindings from a selected pattern:
; let* fires its definition as a rule, a let per pair; case tries its key
; against each row in turn, and the first row refuses it.
!(let* (($x 3) ($y (* $x 4))) (+ $x $y))
!(case (some 7) ((none 0) ((some $x) (+ $x 1))))
