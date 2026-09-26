; Under _fixtures, so an index never lists it. Its only marked lines write the
; grapher's configuration, so the program marks none of its own forms and every
; atom that is not a definition is a head.
!(add-atom &mettagrapher (= (setting output view) graph))
(style (size f 2))
(= (f $x) (* $x 2))
(f 3)
