; Purpose: Compare sequential bindings with bindings from a selected pattern:
; case tries its key against each row in turn, and the first row refuses it.
!(let* (($x 3) ($y (* $x 4))) (+ $x $y))
!(case (some 7) ((none 0) ((some $x) (+ $x 1))))
