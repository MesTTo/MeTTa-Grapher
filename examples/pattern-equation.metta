; Purpose: Whole expressions bind to nested patterns and move to different argument positions.
(= (swap (pair $a $b)) (pair $b $a))
!(swap (pair left right))
